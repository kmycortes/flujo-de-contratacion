/**
 * ============================================================================
 * BUZÓN SEGURO DE COTIZACIONES WEB - AED CONSTRUCTORES S.A.S.
 * ============================================================================
 * Seguridad estricta:
 *  - Los contratistas SOLO pueden consultar la invitación pública de su token
 *    (sin presupuestos ni precios internos) y ENVIAR su propia oferta (write-only).
 *  - NINGÚN contratista puede listar ofertas de otros ni consultar datos internos.
 *  - Las operaciones administrativas (publicar invitación, cerrar convocatoria y
 *    sincronizar ofertas hacia el Cuadro Comparativo) exigen ADMIN_KEY.
 *
 * Pasos de publicación (1 sola vez):
 *  1. Abre https://script.google.com y crea un proyecto nuevo: "Buzon Cotizaciones AED".
 *  2. Copia el código con tu clave desde el botón "Copiar Código Apps Script" dentro del
 *     aplicativo de Contratación AED (o reemplaza ADMIN_KEY aquí abajo).
 *  3. (Recomendado - para servir el formulario directamente sin servidor externo):
 *     En Apps Script haz clic en "+" > HTML, llámalo exactamente "Formulario"
 *     y pega el contenido de contratacion_app/formulario-cotizacion.html.
 *  4. Clic en "Implementar" > "Nueva implementación" > Tipo: "Aplicación web":
 *       - Ejecutar como: Yo (tu cuenta)
 *       - Quién tiene acceso: Cualquier persona
 *  5. Copia la URL terminada en /exec y pégala en el aplicativo de Contratación AED.
 * ============================================================================
 */

const ADMIN_KEY = 'REEMPLAZAR_CON_TU_CLAVE_DESDE_LA_APP_AED';
const SPREADSHEET_NAME = 'AED_Buzon_Cotizaciones_Web';
const DRIVE_PDF_FOLDER_NAME = 'AED_Propuestas_Web_PDF';
const SHEET_INVITATIONS = 'Invitaciones_Publicas';
const SHEET_SUBMISSIONS = 'Ofertas_Recibidas';

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('AED_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      // Fall through to create
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('AED_SPREADSHEET_ID', active.getId());
    return active;
  }
  const ss = SpreadsheetApp.create(SPREADSHEET_NAME);
  props.setProperty('AED_SPREADSHEET_ID', ss.getId());
  return ss;
}

function getOrCreateSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getOrCreatePdfFolder_() {
  const folders = DriveApp.getFoldersByName(DRIVE_PDF_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(DRIVE_PDF_FOLDER_NAME);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findInvitationByToken_(token) {
  if (!token) return null;
  const ss = getOrCreateSpreadsheet_();
  const sh = getOrCreateSheet_(ss, SHEET_INVITATIONS, [
    'token', 'reqId', 'consecutivoCodigo', 'obraNombre', 'estado', 'fechaLimite', 'updatedAt', 'payloadJson'
  ]);
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(token).trim()) {
      return {
        rowIndex: i + 1,
        token: String(rows[i][0]),
        reqId: String(rows[i][1]),
        estado: String(rows[i][4] || 'abierta'),
        fechaLimite: String(rows[i][5] || ''),
        payload: JSON.parse(String(rows[i][7] || '{}'))
      };
    }
  }
  return null;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || '');

  if (action === 'getInvitation') {
    const token = String(params.token || '').trim();
    const inv = findInvitationByToken_(token);
    if (!inv) {
      return jsonResponse_({ ok: false, error: 'Invitación no encontrada o enlace inválido.' });
    }
    return jsonResponse_({
      ok: true,
      estado: inv.estado,
      invitation: inv.payload
    });
  }

  const token = String(params.inv || params.token || '').trim();
  try {
    let html = HtmlService.createHtmlOutputFromFile('Formulario').getContent();
    const inv = token ? findInvitationByToken_(token) : null;
    const bootstrap = {
      token: token,
      estado: inv ? inv.estado : 'invalid',
      invitation: inv ? inv.payload : null,
      apiUrl: ScriptApp.getService().getUrl()
    };
    const injectScript = '<script>window.__AED_GAS_BOOTSTRAP__ = ' + JSON.stringify(bootstrap).replace(/<\//g, '<\\/') + ';</script>';
    html = html.replace('</head>', injectScript + '</head>');
    return HtmlService.createHtmlOutput(html)
      .setTitle('Formulario de Cotización — AED Constructores')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return jsonResponse_({
      ok: true,
      service: 'AED Buzón Seguro de Cotizaciones Web',
      hint: 'Cree el archivo HTML "Formulario" en Apps Script o configure publicFormBaseUrl en el aplicativo.'
    });
  }
}

function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(rawBody);
    const action = String(data.action || '');

    // ACCIÓN PÚBLICA WRITE-ONLY: CONTRATISTA ENVÍA SU COTIZACIÓN
    if (action === 'submitQuote') {
      const sub = data.submission;
      if (!sub || !sub.token || !sub.nombre || !sub.nit) {
        return jsonResponse_({ ok: false, error: 'Faltan datos obligatorios de la oferta (Razón Social, NIT o token).' });
      }
      const inv = findInvitationByToken_(sub.token);
      if (!inv) {
        return jsonResponse_({ ok: false, error: 'El enlace de licitación no es válido.' });
      }
      if (inv.estado !== 'abierta') {
        return jsonResponse_({ ok: false, error: 'Esta convocatoria ya fue cerrada y no recibe más ofertas.' });
      }

      let pdfDriveId = '';
      let pdfNombre = '';
      let pdfSize = 0;
      const subToStore = Object.assign({}, sub);
      if (sub.propuestaPdf && sub.propuestaPdf.dataUrl) {
        try {
          const match = String(sub.propuestaPdf.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
          if (match) {
            const mime = match[1] || 'application/pdf';
            const decoded = Utilities.base64Decode(match[2]);
            const safeName = (sub.receiptCode || 'COT') + '_' + (sub.propuestaPdf.nombre || 'Propuesta.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
            const blob = Utilities.newBlob(decoded, mime, safeName);
            const file = getOrCreatePdfFolder_().createFile(blob);
            pdfDriveId = file.getId();
            pdfNombre = sub.propuestaPdf.nombre || safeName;
            pdfSize = Number(sub.propuestaPdf.size) || decoded.length;
          }
        } catch (pdfErr) {
          // Continuar guardando la oferta económica
        }
        subToStore.propuestaPdf = null;
      }

      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_SUBMISSIONS, [
        'submissionId', 'receiptCode', 'token', 'reqId', 'consecutivoCodigo',
        'submittedAt', 'razonSocial', 'nit', 'pdfDriveId', 'pdfNombre', 'pdfSize', 'submissionJson'
      ]);

      const receiptCode = sub.receiptCode || ('COT-' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMdd-HHmmss'));
      subToStore.receiptCode = receiptCode;
      subToStore.reqId = inv.reqId;

      sh.appendRow([
        subToStore.submissionId || ('sub_' + new Date().getTime()),
        receiptCode,
        subToStore.token,
        inv.reqId,
        inv.payload.consecutivoCodigo || '',
        subToStore.submittedAt || new Date().toISOString(),
        subToStore.nombre,
        subToStore.nit,
        pdfDriveId,
        pdfNombre,
        pdfSize,
        JSON.stringify(subToStore)
      ]);

      return jsonResponse_({
        ok: true,
        receiptCode: receiptCode,
        message: 'Cotización radicada exitosamente.'
      });
    }

    // ACCIONES PRIVADAS (EXIGEN ADMIN_KEY DE AED)
    if (String(data.adminKey || '') !== ADMIN_KEY) {
      return jsonResponse_({ ok: false, error: 'No autorizado (clave administrativa inválida).' });
    }

    if (action === 'ping') {
      const ss = getOrCreateSpreadsheet_();
      return jsonResponse_({
        ok: true,
        version: '1.0',
        message: 'Buzón AED conectado correctamente (' + ss.getName() + ').'
      });
    }

    if (action === 'publishInvitation') {
      const inv = data.invitation;
      if (!inv || !inv.token || !inv.reqId) {
        return jsonResponse_({ ok: false, error: 'Invitación incompleta.' });
      }
      const estado = data.active === false ? 'cerrada' : 'abierta';
      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_INVITATIONS, [
        'token', 'reqId', 'consecutivoCodigo', 'obraNombre', 'estado', 'fechaLimite', 'updatedAt', 'payloadJson'
      ]);

      const existing = findInvitationByToken_(inv.token);
      const rowData = [
        inv.token,
        inv.reqId,
        inv.consecutivoCodigo || '',
        inv.obraNombre || '',
        estado,
        inv.fechaLimite || '',
        new Date().toISOString(),
        JSON.stringify(inv)
      ];

      if (existing) {
        sh.getRange(existing.rowIndex, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }

      return jsonResponse_({ ok: true, token: inv.token, estado: estado });
    }

    if (action === 'setInvitationStatus') {
      const token = String(data.token || '').trim();
      const existing = findInvitationByToken_(token);
      if (!existing) {
        return jsonResponse_({ ok: false, error: 'Invitación no encontrada.' });
      }
      const ss = getOrCreateSpreadsheet_();
      const sh = ss.getSheetByName(SHEET_INVITATIONS);
      const estado = data.active ? 'abierta' : 'cerrada';
      sh.getRange(existing.rowIndex, 5).setValue(estado);
      sh.getRange(existing.rowIndex, 7).setValue(new Date().toISOString());
      return jsonResponse_({ ok: true, estado: estado });
    }

    if (action === 'listSubmissions') {
      const reqId = String(data.reqId || '').trim();
      const token = String(data.token || '').trim();
      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_SUBMISSIONS, [
        'submissionId', 'receiptCode', 'token', 'reqId', 'consecutivoCodigo',
        'submittedAt', 'razonSocial', 'nit', 'pdfDriveId', 'pdfNombre', 'pdfSize', 'submissionJson'
      ]);

      const rows = sh.getDataRange().getValues();
      const results = [];
      for (let i = 1; i < rows.length; i++) {
        const rowToken = String(rows[i][2] || '').trim();
        const rowReqId = String(rows[i][3] || '').trim();
        if ((reqId && rowReqId === reqId) || (token && rowToken === token)) {
          try {
            const parsed = JSON.parse(String(rows[i][11] || '{}'));
            const pdfDriveId = String(rows[i][8] || '').trim();
            if (pdfDriveId) {
              try {
                const file = DriveApp.getFileById(pdfDriveId);
                const blob = file.getBlob();
                const b64 = Utilities.base64Encode(blob.getBytes());
                parsed.propuestaPdf = {
                  nombre: String(rows[i][9] || file.getName()),
                  size: Number(rows[i][10]) || blob.getBytes().length,
                  dataUrl: 'data:' + (blob.getContentType() || 'application/pdf') + ';base64,' + b64
                };
              } catch (ePdf) {
                // ignore if file removed
              }
            }
            results.push(parsed);
          } catch (parseErr) {
            // skip malformed row
          }
        }
      }

      return jsonResponse_({ ok: true, submissions: results });
    }

    return jsonResponse_({ ok: false, error: 'Acción desconocida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
