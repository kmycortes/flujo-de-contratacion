#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Importador seguro por API REST v3 para OpenProject.
- Nunca guarda el token en disco ni lo muestra en pantalla.
- Evita duplicados verificando paquetes existentes por Asunto.
- Respeta 100% la jerarquía Padre -> Hijo (incluyendo épicas existentes #320, #347, #352, #367, #390).
- Solo usa librerías estándar de Python 3 (sin pip install).
"""

import base64
import csv
import getpass
import json
import os
import re
import sys
import traceback
import urllib.error
import urllib.parse
import urllib.request

# Evitar errores de codificación en consola de Windows (cp1252)
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
if hasattr(sys.stderr, "reconfigure"):
    try:
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

BASE_URL = "https://oproj.aed-it.com"
PROJECT_IDENTIFIER = "flujo-de-contratacion-de-obra"

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_NEW_PATH = os.path.join(SCRIPT_DIR, "OpenProject_Solo_Nuevos_Para_Importar.csv")

UPDATES_EXISTING = {
    330: "[TASK-03.1] Agregar campos objetoContrato, alcance y tipoContratacion en creación de requerimiento (TableroRequerimientosView.tsx)",
    340: "[TASK-05.2] Construir selector modal con filtro reactivo por texto y capítulo en EdtModal.tsx y SolicitudProyeccionView.tsx",
    342: "[TASK-06.1] Implementar acordeones de detalle técnico por ítem homologado en SolicitudProyeccionView.tsx",
    393: "[TASK-19.2] Optimizar script compilar.py para inyección de binarios (Logo AED, SheetJS) en Base64 dentro de index.html",
}


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip()).lower()


class OpenProjectClient:
    def __init__(self, base_url: str, api_token: str):
        self.base_url = base_url.rstrip("/")
        auth_bytes = f"apikey:{api_token}".encode("utf-8")
        self.auth_header = "Basic " + base64.b64encode(auth_bytes).decode("ascii")

    def request(self, method: str, path: str, payload=None):
        url = path if path.startswith("http") else f"{self.base_url}{path}"
        data = None
        headers = {
            "Authorization": self.auth_header,
            "Accept": "application/hal+json, application/json",
        }
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read().decode("utf-8")
                return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            body = ""
            try:
                body = e.read().decode("utf-8", errors="replace")
            except Exception:
                pass
            detail = body
            try:
                parsed = json.loads(body)
                detail = parsed.get("message") or body
            except Exception:
                pass
            raise RuntimeError(f"HTTP {e.code} en {method} {path}: {detail}")
        except urllib.error.URLError as e:
            raise RuntimeError(f"No se pudo conectar a {url}: {e.reason}")


def fetch_all_work_packages(client: OpenProjectClient, project_id: str):
    items = []
    offset = 1
    page_size = 200
    while True:
        qs = urllib.parse.urlencode({"offset": offset, "pageSize": page_size})
        res = client.request("GET", f"/api/v3/projects/{project_id}/work_packages?{qs}")
        elements = res.get("_embedded", {}).get("elements", [])
        items.extend(elements)
        total = res.get("total", len(items))
        if len(items) >= total or not elements:
            break
        offset += 1
    return items


def build_lookup(elements):
    out = {}
    for el in elements:
        name = el.get("name", "")
        href = el.get("_links", {}).get("self", {}).get("href", "")
        if name and href:
            out[norm(name)] = href
    return out


def resolve_parent_id(padre_raw: str, subject_to_id: dict):
    padre_raw = (padre_raw or "").strip()
    if not padre_raw:
        return None

    # Caso 1: referencia explícita a un paquete existente tipo "Tarea #320: ..."
    m = re.search(r"#(\d+)\b", padre_raw)
    if m:
        return int(m.group(1))

    # Caso 2: referencia por Asunto de un paquete ya existente o recién creado
    key = norm(padre_raw)
    if key in subject_to_id:
        return subject_to_id[key]

    return None


def main():
    print("=" * 72)
    print("  IMPORTADOR OPENPROJECT API v3 - FLUJO DE CONTRATACIÓN AED")
    print("=" * 72)
    print(f"Servidor : {BASE_URL}")
    print(f"Proyecto : {PROJECT_IDENTIFIER}")
    print(f"Archivo  : {CSV_NEW_PATH}")
    print()

    if not os.path.exists(CSV_NEW_PATH):
        print(f"[ERROR] No se encontró el archivo CSV: {CSV_NEW_PATH}")
        sys.exit(1)

    token = os.environ.get("OPENPROJECT_API_TOKEN", "").strip()
    if not token:
        print("Ingresa tu Token de API de OpenProject (al escribir o pegar no se verá en pantalla).")
        token = getpass.getpass("Token de API: ").strip()

    if not token:
        print("[ERROR] Token vacío. Operación cancelada.")
        sys.exit(1)

    client = OpenProjectClient(BASE_URL, token)

    print("\n1) Verificando conexión y metadatos en OpenProject...")
    try:
        proj = client.request("GET", f"/api/v3/projects/{PROJECT_IDENTIFIER}")
        print(f"   ✓ Proyecto conectado: {proj.get('name')} (id interno: {proj.get('id')})")

        types_res = client.request("GET", f"/api/v3/projects/{PROJECT_IDENTIFIER}/types")
        types_map = build_lookup(types_res.get("_embedded", {}).get("elements", []))

        statuses_res = client.request("GET", "/api/v3/statuses")
        statuses_map = build_lookup(statuses_res.get("_embedded", {}).get("elements", []))

        priorities_res = client.request("GET", "/api/v3/priorities")
        priorities_map = build_lookup(priorities_res.get("_embedded", {}).get("elements", []))

        existing_wps = fetch_all_work_packages(client, PROJECT_IDENTIFIER)
        print(f"   ✓ Paquetes de trabajo existentes en el proyecto: {len(existing_wps)}")
    except Exception as e:
        print(f"\n[ERROR DE CONEXIÓN / PERMISOS] {e}")
        sys.exit(1)

    subject_to_id = {}
    id_to_wp = {}
    for wp in existing_wps:
        wp_id = wp.get("id")
        subj = wp.get("subject", "")
        if wp_id:
            id_to_wp[wp_id] = wp
            if subj:
                subject_to_id[norm(subj)] = wp_id

    with open(CSV_NEW_PATH, "r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))

    print(f"   ✓ Filas leídas en CSV de nuevos paquetes: {len(rows)}")

    # Verificar que los valores de Tipo, Estado y Prioridad existan en el servidor
    missing_meta = set()
    for row in rows:
        t = row.get("Tipo", "").strip()
        s = row.get("Estado", "").strip()
        p = row.get("Prioridad", "").strip()
        if t and norm(t) not in types_map:
            missing_meta.add(f"Tipo '{t}'")
        if s and norm(s) not in statuses_map:
            missing_meta.add(f"Estado '{s}'")
        if p and norm(p) not in priorities_map:
            missing_meta.add(f"Prioridad '{p}'")

    if missing_meta:
        print("\n[ADVERTENCIA] Algunos nombres no coinciden exactamente en tu OpenProject:")
        for m in sorted(missing_meta):
            print(f"   - {m}")
        print(f"   Tipos disponibles      : {list(types_map.keys())}")
        print(f"   Estados disponibles    : {list(statuses_map.keys())}")
        print(f"   Prioridades disponibles: {list(priorities_map.keys())}")

    while True:
        print("\n" + "-" * 72)
        print("Elige una opción:")
        print("  [1] Simulación (Dry-run) - NO modifica nada, solo valida y muestra qué haría")
        print("  [2] Crear SOLO los paquetes nuevos del CSV (omite los que ya existan)")
        print("  [3] Crear paquetes nuevos + actualizar los 4 asuntos refactorizados (#330, #340, #342, #393)")
        print("  [0] Salir")

        choice = input("\nOpción (1/2/3/0): ").strip()
        if choice == "0" or choice == "":
            print("Saliendo del importador.")
            return
        if choice not in ("1", "2", "3"):
            print("Opción no válida. Ingresa 1, 2, 3 o 0.")
            continue

        dry_run = (choice == "1")
        do_updates = (choice == "3")

        # Copia local del mapa para no contaminar con IDs negativos en simulación
        working_subject_to_id = dict(subject_to_id)

        created_count = 0
        skipped_count = 0
        updated_count = 0
        error_count = 0

        print("\n2) Procesando paquetes nuevos...")
        for idx, row in enumerate(rows, 1):
            subject = (row.get("Asunto") or "").strip()
            tipo = (row.get("Tipo") or "Tarea").strip()
            estado = (row.get("Estado") or "Nuevo").strip()
            prioridad = (row.get("Prioridad") or "Normal").strip()
            padre_raw = (row.get("Padre") or "").strip()

            if not subject:
                continue

            if norm(subject) in working_subject_to_id:
                existing_id = working_subject_to_id[norm(subject)]
                print(f"   [{idx:02d}/{len(rows)}] OMITIDO (ya existe como #{existing_id}): {subject}")
                skipped_count += 1
                continue

            parent_id = resolve_parent_id(padre_raw, working_subject_to_id)
            if padre_raw and parent_id is None and not dry_run:
                print(f"   [{idx:02d}/{len(rows)}] [AVISO] No se encontró padre '{padre_raw}', se creará en raíz.")

            links = {}
            if norm(tipo) in types_map:
                links["type"] = {"href": types_map[norm(tipo)]}
            if norm(estado) in statuses_map:
                links["status"] = {"href": statuses_map[norm(estado)]}
            if norm(prioridad) in priorities_map:
                links["priority"] = {"href": priorities_map[norm(prioridad)]}
            if parent_id is not None:
                links["parent"] = {"href": f"/api/v3/work_packages/{parent_id}"}

            payload = {
                "subject": subject,
                "_links": links,
            }

            if dry_run:
                parent_lbl = f"#{parent_id}" if (parent_id and parent_id > 0) else (f"nuevo padre '{padre_raw[:40]}'" if padre_raw else "raíz")
                print(f"   [{idx:02d}/{len(rows)}] [DRY-RUN] Crearía: {subject}  (Padre: {parent_lbl})")
                working_subject_to_id[norm(subject)] = -(idx)
                created_count += 1
                continue

            try:
                created = client.request(
                    "POST",
                    f"/api/v3/projects/{PROJECT_IDENTIFIER}/work_packages",
                    payload=payload,
                )
                new_id = created.get("id")
                working_subject_to_id[norm(subject)] = new_id
                subject_to_id[norm(subject)] = new_id
                parent_lbl = f"#{parent_id}" if parent_id else "raíz"
                print(f"   [{idx:02d}/{len(rows)}] [OK] CREADO #{new_id} (Padre: {parent_lbl}): {subject}")
                created_count += 1
            except Exception as e:
                print(f"   [{idx:02d}/{len(rows)}] [ERROR] creando '{subject}': {e}")
                error_count += 1

        if do_updates or dry_run:
            print("\n3) Revisando actualización de los 4 paquetes existentes (#330, #340, #342, #393)...")
            for wp_id, new_subject in UPDATES_EXISTING.items():
                wp = id_to_wp.get(wp_id)
                if not wp:
                    print(f"   - #{wp_id} no encontrado en el proyecto, se omite.")
                    continue
                if wp.get("subject", "").strip() == new_subject.strip():
                    print(f"   - #{wp_id} ya tiene el asunto actualizado.")
                    continue
                if dry_run:
                    print(f"   - [DRY-RUN] Actualizaría #{wp_id} -> {new_subject}")
                    continue
                try:
                    patch_payload = {
                        "lockVersion": wp.get("lockVersion", 0),
                        "subject": new_subject,
                    }
                    updated_wp = client.request("PATCH", f"/api/v3/work_packages/{wp_id}", payload=patch_payload)
                    id_to_wp[wp_id] = updated_wp
                    print(f"   [OK] ACTUALIZADO #{wp_id}: {new_subject}")
                    updated_count += 1
                except Exception as e:
                    print(f"   [ERROR] actualizando #{wp_id}: {e}")
                    error_count += 1

        print("\n" + "=" * 72)
        if dry_run:
            print(f"SIMULACIÓN TERMINADA: {created_count} por crear, {skipped_count} ya existentes.")
            print("Ahora puedes elegir [2] o [3] en el menú sin volver a escribir tu token.")
        else:
            print(
                f"PROCESO TERMINADO: {created_count} creados, {updated_count} actualizados, "
                f"{skipped_count} omitidos (ya existían), {error_count} errores."
            )
        print("=" * 72)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nOperación interrumpida por el usuario.")
    except SystemExit:
        pass
    except Exception:
        print("\n[ERROR INESPERADO]")
        traceback.print_exc()
    finally:
        try:
            input("\nPresiona Enter para cerrar esta ventana...")
        except EOFError:
            pass
