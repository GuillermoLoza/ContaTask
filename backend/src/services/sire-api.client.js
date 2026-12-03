import { Readable } from 'node:stream';
import AdmZip from 'adm-zip';
import * as tus from 'tus-js-client';

/**
 * Cliente de Integración Oficial con el Servicio Web API SUNAT SIRE
 * Normativa: R.S. N° 000112-2021/SUNAT, R.S. N° 000040-2022/SUNAT y modificatorias.
 * Manual de Servicios Web API - SIRE Compras v22.
 *
 * Endpoints Oficiales:
 * - OAuth 2.0 Token (5.1): https://api-seguridad.sunat.gob.pe/v1/clientessol/{client_id}/oauth2/token/
 * - SIRE Producción:       https://api-sire.sunat.gob.pe/v1/contribuyente/migeigv/libros
 * - SIRE Beta:             https://api-sire-beta.sunat.gob.pe/v1/contribuyente/migeigv/libros
 */
export class SunatSireApiClient {
  static URL_AUTH = 'https://api-seguridad.sunat.gob.pe/v1/clientessol';
  static URL_SIRE_PROD = 'https://api-sire.sunat.gob.pe/v1/contribuyente/mype';
  static URL_SIRE_BETA = 'https://api-sire-beta.sunat.gob.pe/v1/contribuyente/mype';
  static DEFAULT_TIMEOUT_MS = 8000;

  /**
   * Obtiene el dominio base de api-sire según ambiente ('prod' o 'beta')
   */
  static getDomainBase(ambiente = 'prod') {
    return ambiente === 'beta' ? 'https://api-sire-beta.sunat.gob.pe' : 'https://api-sire.sunat.gob.pe';
  }

  /**
   * Obtiene la URL base de SIRE según el ambiente configurado
   */
  static getBaseSireUrl(ambiente = 'prod') {
    return ambiente === 'beta' ? this.URL_SIRE_BETA : this.URL_SIRE_PROD;
  }

  /**
   * Solicita o renueva el token OAuth 2.0 ante el servidor de seguridad de SUNAT
   * @param {Object} creds
   * @param {string} creds.clientId Client ID generado en SOL
   * @param {string} creds.clientSecret Client Secret generado en SOL
   * @param {string} creds.ruc RUC del contribuyente (11 dígitos)
   * @param {string} creds.usuarioSol Usuario SOL secundario o principal
   * @param {string} creds.claveSol Clave SOL
   * @param {number} [timeoutMs] Timeout opcional en milisegundos
   */
  static async solicitarToken({ clientId, clientSecret, ruc, usuarioSol, claveSol, timeoutMs = this.DEFAULT_TIMEOUT_MS }) {
    if (!clientId || !clientSecret) {
      throw new Error('Faltan credenciales de Servicio Web SUNAT (Client ID o Client Secret).');
    }
    if (!ruc || !usuarioSol || !claveSol) {
      throw new Error('Faltan credenciales SOL (RUC, Usuario SOL o Clave SOL).');
    }

    const cleanClientId = clientId.trim();
    const cleanClientSecret = clientSecret.trim();
    const cleanRuc = ruc.trim();
    const cleanUsuario = usuarioSol.trim().toUpperCase();
    const cleanClave = claveSol.trim();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const bodyParams = new URLSearchParams({
      grant_type: 'password',
      scope: 'https://api-sire.sunat.gob.pe',
      client_id: cleanClientId,
      client_secret: cleanClientSecret,
      username: `${cleanRuc}${cleanUsuario}`,
      password: cleanClave
    });

    const tokenUrl = `${this.URL_AUTH}/${encodeURIComponent(cleanClientId)}/oauth2/token/`;

    try {
      console.log('tokenUrl', tokenUrl)
      const response = await fetch(tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: bodyParams.toString(),
        signal: controller.signal
      });

      clearTimeout(timer);

      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }

      if (!response.ok) {
        const errorDesc = data.error_description || data.error || data.message || `Error HTTP ${response.status}`;
        const err = new Error(`Error de autenticación SUNAT (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = tokenUrl;
        err.data = data;
        throw err;
      }

      if (!data.access_token) {
        throw new Error('La respuesta de SUNAT no contiene access_token.');
      }

      const expiresIn = Number(data.expires_in) || 3600;
      const expiresAt = new Date(Date.now() + (expiresIn - 300) * 1000); // 5 min de margen

      return {
        accessToken: data.access_token,
        tokenType: data.token_type || 'Bearer',
        expiresIn: expiresIn,
        expiresAt: expiresAt
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al conectar con el servidor OAuth de SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * Consulta comprobantes de la propuesta oficial SIRE (RCE o RVIE)
   * GET /v1/contribuyente/mype/{compras|ventas}/propuesta/{periodo}/comprobantes
   * @param {Object} params
   * @param {string} params.token Token Bearer de SUNAT
   * @param {string} params.periodo Periodo en formato YYYY-MM o YYYYMM (ej. 2026-08 o 202608)
   * @param {string} params.tipoRegistro 'RCE' para Compras o 'RVIE' para Ventas
   * @param {number} [params.pagina=1] Número de página
   * @param {number} [params.registrosPorPagina=100] Registros por página (máx 1000)
   * @param {string} [params.ambiente='prod'] 'prod' o 'beta'
   * @param {number} [params.timeoutMs]
   */
  static async consultarPropuestaComprobantes({
    token,
    periodo,
    tipoRegistro = 'RCE',
    pagina = 1,
    registrosPorPagina = 100,
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para consultar propuesta SIRE.');

    const periodoClean = String(periodo).replace(/\D/g, ''); // '202608'
    const tipoNorm = tipoRegistro.toUpperCase();
    const endpointTipo = tipoNorm === 'RCE' ? 'compras' : 'ventas';
    const libroPath = tipoNorm === 'RCE' ? 'rce' : 'rvie';
    const domainBase = ambiente === 'beta' ? 'https://api-sire-beta.sunat.gob.pe' : 'https://api-sire.sunat.gob.pe';

    // Endpoints oficiales SUNAT SIRE (MIGE IGV v1 + fallback mype)
    const oficialParams = new URLSearchParams({
      codOrigenEnvio: '2',
      page: String(pagina),
      perPage: String(registrosPorPagina)
    });
    const mypeParams = new URLSearchParams({
      numPagina: String(pagina),
      numRegXPag: String(registrosPorPagina)
    });

    const candidateUrls = [
      `${domainBase}/v1/contribuyente/migeigv/libros/${libroPath}/propuesta/web/propuestas/${periodoClean}/busquedapropuesta?${oficialParams.toString()}`,
      `${domainBase}/v1/contribuyente/mype/${endpointTipo}/propuesta/${periodoClean}/comprobantes?${mypeParams.toString()}`
    ];

    let lastError = null;

    for (const url of candidateUrls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json',
            'Content-Type': 'application/json'
          },
          signal: controller.signal
        });

        clearTimeout(timer);

        const responseText = await response.text();
        let data = {};
        try {
          data = JSON.parse(responseText);
        } catch {
          data = { raw: responseText };
        }

        if (!response.ok) {
          const errorDesc = data.message || data.error || data.desError || `HTTP ${response.status}`;
          const err = new Error(`Error en API SIRE SUNAT [${libroPath.toUpperCase()}] (${response.status}): ${errorDesc}`);
          err.status = response.status;
          err.url = url;
          err.data = data;
          lastError = err;
          // Si devuelve 404 en el primer endpoint, probar siguiente ruta antes de fallar
          if (response.status === 404) continue;
          throw err;
        }

        // SUNAT retorna los comprobantes dentro de 'registros', 'comprobantes' o arreglo directo
        const rawList = Array.isArray(data)
          ? data
          : (data.registros || data.comprobantes || data.items || data.detalle || []);

        return {
          success: true,
          urlConsultada: url,
          statusHttp: response.status,
          periodo: periodoClean,
          tipoRegistro: tipoNorm,
          totalRegistros: data.paginacion?.totalRegistros ?? data.pagination?.totalRecords ?? rawList.length,
          pagina: data.paginacion?.numPag ?? data.pagination?.page ?? pagina,
          registrosPorPagina: data.paginacion?.numReg ?? data.pagination?.perPage ?? registrosPorPagina,
          comprobantes: rawList,
          rawResponse: data
        };
      } catch (err) {
        clearTimeout(timer);
        if (err.name === 'AbortError') {
          const timeoutErr = new Error(`Tiempo de espera agotado al consultar API SIRE SUNAT (${timeoutMs / 1000}s).`);
          timeoutErr.code = 'ETIMEDOUT';
          throw timeoutErr;
        }
        lastError = err;
        if (err.status && err.status !== 404) {
          throw err;
        }
      }
    }

    throw lastError || new Error('No se pudo consultar la propuesta en los endpoints SIRE de SUNAT.');
  }

  /**
   * 5.34 Servicio Web API Descargar Propuesta (SUNAT SIRE MIGE IGV)
   * - RCE: GET /v1/contribuyente/migeigv/libros/rce/propuesta/web/propuesta/{perTributario}/exportacioncomprobantepropuesta
   * - RVIE: GET /v1/contribuyente/migeigv/libros/rvie/propuesta/web/propuesta/{perTributario}/exportapropuesta
   * Retorna: { numTicket }
   */
  static async solicitarTicketPropuesta({
    token,
    periodo,
    tipoRegistro = 'RCE',
    codTipoArchivo = '0',
    codOrigenEnvio = '2',
    fecEmisionIni,
    fecEmisionFin,
    codTipoCDP,
    numSerieCDP,
    numCDP,
    codInconsistencia,
    codCar,
    numDocAdquiriente,
    mtoDesde,
    mtoHasta,
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para solicitar ticket SIRE.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    if (!/^\d{6}$/.test(periodoClean)) {
      const err = new Error('Formato de "perTributario" no cumple con "yyyymm".');
      err.status = 422;
      throw err;
    }

    const tipoArchivoStr = String(codTipoArchivo ?? '0');
    if (!['0', '1'].includes(tipoArchivoStr)) {
      const err = new Error('Código de tipo de archivo inválido (solo 0: txt o 1: csv).');
      err.status = 422;
      throw err;
    }

    if ((mtoDesde !== undefined && mtoHasta === undefined) || (mtoHasta !== undefined && mtoDesde === undefined)) {
      const err = new Error('Si se filtra por monto, debe ingresar tanto mtoDesde como mtoHasta.');
      err.status = 422;
      throw err;
    }

    const tipoNorm = tipoRegistro.toUpperCase();
    const domainBase = ambiente === 'beta' ? 'https://api-sire-beta.sunat.gob.pe' : 'https://api-sire.sunat.gob.pe';

    const params = new URLSearchParams({
      codTipoArchivo: tipoArchivoStr,
      codOrigenEnvio: String(codOrigenEnvio || '2')
    });

    if (fecEmisionIni) params.set('fecEmisionIni', String(fecEmisionIni));
    if (fecEmisionFin) params.set('fecEmisionFin', String(fecEmisionFin));
    if (codTipoCDP) params.set('codTipoCDP', String(codTipoCDP));
    if (numSerieCDP) params.set('numSerieCDP', String(numSerieCDP));
    if (numCDP) params.set('numCDP', String(numCDP));
    if (codInconsistencia) params.set('codInconsistencia', String(codInconsistencia));
    if (codCar) params.set('codCar', String(codCar));
    if (numDocAdquiriente) params.set('numDocAdquiriente', String(numDocAdquiriente));
    if (mtoDesde !== undefined) params.set('mtoDesde', String(mtoDesde));
    if (mtoHasta !== undefined) params.set('mtoHasta', String(mtoHasta));

    const url = tipoNorm === 'RCE'
      ? `${domainBase}/v1/contribuyente/migeigv/libros/rce/propuesta/web/propuesta/${periodoClean}/exportacioncomprobantepropuesta?${params.toString()}`
      : `${domainBase}/v1/contribuyente/migeigv/libros/rvie/propuesta/web/propuesta/${periodoClean}/exportapropuesta?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      console.log('url', url)
      console.log('token', token)

      clearTimeout(timer);

      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }
      if (!response.ok) {
        const errorDesc = data.msg || data.message || data.error || data.desError || `HTTP ${response.status}`;
        const err = new Error(`Error solicitando descarga/ticket SIRE (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }
      console.log(4)

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        numTicket: data.numTicket || data.numPedido || null,
        fecRecepcion: data.fecRecepcion || new Date().toISOString(),
        raw: data
      };
    } catch (err) {
      console.log('err', err)
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al solicitar descarga SIRE SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * 5.31 Servicio Web Api consultar estado ticket (Manual v22 p. 79-82)
   * GET /v1/contribuyente/migeigv/libros/rvierce/gestionprocesosmasivos/web/masivo/consultaestadotickets
   */
  static async consultarEstadoTicket({
    token,
    periodo,
    numTicket = '',
    page = 1,
    perPage = 20,
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para consultar estado de ticket.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    if (!/^\d{6}$/.test(periodoClean)) {
      const err = new Error('Formato de "perIni"/"perFin" no cumple con "yyyymm".');
      err.status = 422;
      throw err;
    }

    const domainBase = this.getDomainBase(ambiente);
    const params = new URLSearchParams({
      perIni: periodoClean,
      perFin: periodoClean,
      page: String(page || 1),
      perPage: String(perPage || 20)
    });
    if (numTicket) {
      params.set('numTicket', String(numTicket));
    } else {
      params.set('numTicket', '');
    }

    const url = `${domainBase}/v1/contribuyente/migeigv/libros/rvierce/gestionprocesosmasivos/web/masivo/consultaestadotickets?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });

      clearTimeout(timer);
      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }

      if (!response.ok) {
        const errorDesc = data.msg || data.message || data.error || data.desError || `HTTP ${response.status}`;
        const err = new Error(`Error consultando ticket SUNAT (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      const registros = Array.isArray(data.registros) ? data.registros : [];
      const reg = (numTicket ? registros.find(r => String(r.numTicket) === String(numTicket)) : null) || registros[0] || null;

      const archivosReporte = Array.isArray(reg?.archivoReporte)
        ? reg.archivoReporte
          .filter(a => a?.nomArchivoReporte)
          .map(a => ({
            nomArchivoReporte: a.nomArchivoReporte,
            // El manual 5.31 documenta el campo como "codTipoAchivoReporte"; aceptamos ambas grafías
            codTipoArchivoReporte: a.codTipoAchivoReporte !== undefined
              ? a.codTipoAchivoReporte
              : (a.codTipoArchivoReporte ?? null)
          }))
        : [];

      if (archivosReporte.length === 0 && reg?.detalleTicket?.nomArchivoReporte) {
        archivosReporte.push({
          nomArchivoReporte: reg.detalleTicket.nomArchivoReporte,
          codTipoArchivoReporte: null
        });
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        numTicket: reg?.numTicket || numTicket || null,
        showReporteDescarga: reg?.showReporteDescarga ?? null,
        codEstado: reg?.codEstadoProceso || reg?.detalleTicket?.codEstadoEnvio || data.codEstado || null,
        desEstado: reg?.desEstadoProceso || reg?.detalleTicket?.desEstadoEnvio || data.desEstado || null,
        codProceso: reg?.codProceso ?? reg?.detalleTicket?.codProceso ?? null,
        codLibro: reg?.codLibro ?? null,
        perTributario: reg?.perTributario ?? periodoClean,
        nomArchivoReporte: archivosReporte[0]?.nomArchivoReporte || null,
        codTipoArchivoReporte: archivosReporte[0]?.codTipoArchivoReporte ?? null,
        archivosReporte,
        fecRespuesta: new Date().toISOString(),
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al consultar ticket en SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * 5.32 Servicio Web Api descargar archivo (Manual v22 p. 82-83)
   * GET /v1/contribuyente/migeigv/libros/rvierce/gestionprocesosmasivos/web/masivo/archivoreporte
   * Retorna el archivo binario (ZIP/TXT/CSV) y extrae su contenido si es .zip
   */
  static async descargarArchivoTicket({
    token,
    nomArchivoReporte,
    codTipoArchivoReporte = '00',
    codLibro = null,
    tipoRegistro = 'RCE',
    perTributario = '',
    periodo = '',
    codProceso = '10',
    numTicket = '',
    ambiente = 'prod',
    timeoutMs = 15000
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para descargar archivo SIRE.');
    if (!nomArchivoReporte) {
      const err = new Error('El campo "nomArchivoReporte" no enviado o es vacío.');
      err.status = 422;
      throw err;
    }

    const tipoArchivoParam = (
      codTipoArchivoReporte === null ||
      codTipoArchivoReporte === undefined ||
      codTipoArchivoReporte === '' ||
      codTipoArchivoReporte === 'null'
    )
      ? '00'
      : String(codTipoArchivoReporte);

    const libroParam = codLibro
      ? String(codLibro)
      : (String(tipoRegistro).toUpperCase() === 'RVIE' ? '140000' : '080000');

    const periodoClean = String(perTributario || periodo || '').replace(/\D/g, '');
    const procesoParam = (codProceso === null || codProceso === undefined || codProceso === '')
      ? '10'
      : String(codProceso);
    const ticketParam = (numTicket === null || numTicket === undefined) ? '' : String(numTicket);

    const domainBase = this.getDomainBase(ambiente);
    const params = new URLSearchParams({
      nomArchivoReporte: String(nomArchivoReporte),
      codTipoArchivoReporte: tipoArchivoParam,
      codLibro: libroParam,
      perTributario: periodoClean,
      codProceso: procesoParam,
      numTicket: ticketParam
    });
    const url = `${domainBase}/v1/contribuyente/migeigv/libros/rvierce/gestionprocesosmasivos/web/masivo/archivoreporte?${params.toString()}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      console.log('url', url)
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });

      clearTimeout(timer);
      const buffer = Buffer.from(await response.arrayBuffer());

      if (!response.ok) {
        const responseText = buffer.toString('utf8');
        let data = {};
        try {
          data = JSON.parse(responseText);
        } catch {
          data = { raw: responseText };
        }
        const errorDesc = data.msg || data.message || data.error || data.desError || `HTTP ${response.status}`;
        const err = new Error(`Error descargando archivo SIRE SUNAT (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      const contentDisposition = response.headers.get('content-disposition') || '';
      const cdMatch = contentDisposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const filename = cdMatch?.[1]?.trim() || String(nomArchivoReporte);
      const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;

      const extractedFiles = [];
      if (isZip) {
        const zip = new AdmZip(buffer);
        for (const entry of zip.getEntries()) {
          if (!entry.isDirectory) {
            extractedFiles.push({
              name: entry.entryName,
              content: entry.getData().toString('utf8')
            });
          }
        }
      } else {
        extractedFiles.push({
          name: filename,
          content: buffer.toString('utf8')
        });
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        filename,
        contentType: response.headers.get('content-type') || (isZip ? 'application/zip' : 'text/plain; charset=utf-8'),
        sizeBytes: buffer.length,
        isZip,
        buffer,
        base64: buffer.toString('base64'),
        extractedFiles
      };
    } catch (err) {
      console.log('err', err)
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al descargar archivo desde SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * 5.33 Servicio Web Api consultar año y mes del RCE / RVIE (Manual v22 p. 83-84)
   * GET /v1/contribuyente/migeigv/libros/rvierce/padron/web/omisos/{codLibro}/periodos
   */
  static async consultarPeriodos({ token, tipoRegistro = 'RCE', ambiente = 'prod', timeoutMs = this.DEFAULT_TIMEOUT_MS }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para consultar periodos.');
    const codLibro = tipoRegistro.toUpperCase() === 'RVIE' ? '140000' : '080000';
    const domainBase = this.getDomainBase(ambiente);
    const url = `${domainBase}/v1/contribuyente/migeigv/libros/rvierce/padron/web/omisos/${codLibro}/periodos`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        signal: controller.signal
      });
      clearTimeout(timer);
      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }

      if (!response.ok) {
        const errorDesc = data.msg || data.message || data.error || `HTTP ${response.status}`;
        const err = new Error(`Error consultando periodos SIRE SUNAT (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        ejercicios: Array.isArray(data) ? data : (data.ejercicios || [data]),
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al consultar periodos SIRE (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * 5.2 Servicio Web Api aceptar propuesta (Manual v22 p. 40)
   * POST /v1/contribuyente/migeigv/libros/{rce|rvie}/propuesta/web/registroslibros/{perTributario}/aceptarpropuesta
   */
  static async aceptarPropuesta({
    token,
    periodo,
    tipoRegistro = 'RCE',
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para Aceptar Propuesta.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    const libroPath = tipoRegistro.toUpperCase() === 'RVIE' ? 'rvie' : 'rce';
    const domainBase = this.getDomainBase(ambiente);
    const url = `${domainBase}/v1/contribuyente/migeigv/libros/${libroPath}/propuesta/web/registroslibros/${periodoClean}/aceptarpropuesta`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        signal: controller.signal
      });

      clearTimeout(timer);
      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }

      if (!response.ok) {
        const errorDesc = data.msg || data.message || data.error || data.desError || `HTTP ${response.status}`;
        const err = new Error(`Error en SUNAT Aceptar Propuesta (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        numTicket: data.numTicket || data.ticket || null,
        fecRecepcion: data.fecRecepcion || new Date().toISOString(),
        codEstado: data.codEstado || null,
        desEstado: data.desEstado || null,
        mensaje: data.mensaje || `Propuesta de ${tipoRegistro === 'RCE' ? 'Compras (RCE)' : 'Ventas (RVIE)'} aceptada en SUNAT.`,
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al aceptar propuesta en SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * Catálogo oficial de Tipos de Comprobante de Pago permitidos en SUNAT SIRE (Manual v22 p. 57, 58, 90)
   */
  static TIPOS_COMPROBANTE_SIRE = [
    { codigo: '01', nombre: 'Factura' },
    { codigo: '03', nombre: 'Boleta de Venta' },
    { codigo: '04', nombre: 'Liquidación de Compra' },
    { codigo: '05', nombre: 'Boleto de Transporte Aéreo' },
    { codigo: '06', nombre: 'Carta de Porte Aéreo' },
    { codigo: '07', nombre: 'Nota de Crédito' },
    { codigo: '08', nombre: 'Nota de Débito' },
    { codigo: '11', nombre: 'Póliza emitida por Bolsas de Valores' },
    { codigo: '12', nombre: 'Ticket o Cinta emitido por Máquina Registradora' },
    { codigo: '13', nombre: 'Documento emitido por Bancos, Financieras y Seguros' },
    { codigo: '14', nombre: 'Recibo por Servicios Públicos (Luz, Agua, Teléfono)' },
    { codigo: '15', nombre: 'Boleto de Transporte Urbano / Interprovincial' },
    { codigo: '16', nombre: 'Boleto de Viaje - Transporte Terrestre Interprovincial' },
    { codigo: '18', nombre: 'Documentos emitidos por AFP' },
    { codigo: '21', nombre: 'Conocimiento de Embarque por Transporte Marítimo' },
    { codigo: '24', nombre: 'Certificado de Pago de Regalías (PERUPETRO)' },
    { codigo: '25', nombre: 'Documento de Atribución (Ley IGV)' },
    { codigo: '27', nombre: 'Seguro Complementario de Trabajo de Riesgo' },
    { codigo: '28', nombre: 'Tarifa Unificada de Uso de Aeropuerto (CORPAC)' },
    { codigo: '30', nombre: 'Documentos emitidos por Empresas Adquirentes (Tarjetas)' },
    { codigo: '32', nombre: 'Documentos emitidos por Concesionarias de Gas Natural' },
    { codigo: '34', nombre: 'Documento del Operador (Sociedades Irregulares)' },
    { codigo: '35', nombre: 'Documento del Partícipe' },
    { codigo: '36', nombre: 'Recibo de Distribución de Gas Natural' },
    { codigo: '37', nombre: 'Documentos que emitan los Concesionarios Rev. Técnica' },
    { codigo: '42', nombre: 'Documentos emitidos por Empresas Adq. Productos' },
    { codigo: '43', nombre: 'Boleto de Compañías de Aviación no regular' },
    { codigo: '44', nombre: 'Boleto emitido por Servicio Ferroviario Público' },
    { codigo: '45', nombre: 'Documentos emitidos por Centros Educativos y Culturales' },
    { codigo: '48', nombre: 'Comprobante de Operaciones - Ley 29972' },
    { codigo: '49', nombre: 'Constancia de Depósito - IVAP' },
    { codigo: '50', nombre: 'Declaración Única de Aduanas (DAM) - Importación' },
    { codigo: '52', nombre: 'Despacho Simplificado de Importación (DSI)' },
    { codigo: '55', nombre: 'Boleto de Transporte Ferroviario (BVME)' },
    { codigo: '56', nombre: 'Comprobante de Pago SEAE' },
    { codigo: '87', nombre: 'Nota de Crédito Especial' },
    { codigo: '88', nombre: 'Nota de Débito Especial' },
    { codigo: '00', nombre: 'Otros comprobantes autorizados' }
  ];

  static encodeTusMetadata(metaObj = {}) {
    return Object.entries(metaObj)
      .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
      .map(([k, v]) => `${k} ${Buffer.from(String(v), 'utf8').toString('base64')}`)
      .join(',');
  }

  static empaquetarTxtEnZip(txtFilename, txtContent) {
    const zip = new AdmZip();
    zip.addFile(txtFilename, Buffer.from(String(txtContent || ''), 'utf8'));
    return zip.toBuffer();
  }

  /**
   * Formatea una fecha a dd/mm/aaaa para archivos planos SUNAT SIRE
   */
  static formatearFechaDmy(fecha) {
    if (!fecha) return '';
    const s = String(fecha).trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    return '';
  }

  /**
   * Construye contenido TXT (pipe '|') en formato oficial SUNAT SIRE RCE / RVIE
   */
  static construirContenidoTxtSunat(comprobantes = [], cliente = {}, periodo = '', tipoRegistro = 'RCE') {
    const cleanPeriod = String(periodo || '').replace(/\D/g, '');
    const isRvie = String(tipoRegistro || 'RCE').toUpperCase() === 'RVIE';
    const numFmt = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n.toFixed(2) : '0.00';
    };

    return comprobantes.map((c) => {
      const extra = (c.datos_adicionales && typeof c.datos_adicionales === 'object') ? c.datos_adicionales : {};
      const fEmi = this.formatearFechaDmy(c.fecha_emision);
      const fVcto = this.formatearFechaDmy(c.fecha_vcto);
      const fMod = this.formatearFechaDmy(extra.fecha_emision_mod || extra.fecEmisionMod);
      const moneda = String(c.moneda || 'PEN').toUpperCase();
      const tc = moneda === 'PEN' ? '' : (Number.isFinite(Number(c.tipo_cambio)) && Number(c.tipo_cambio) > 0 ? Number(c.tipo_cambio).toFixed(3) : '1.000');

      const baseGrav = numFmt(c.base_imponible);
      const igvGrav = numFmt(c.igv);
      const baseGravNoGrav = numFmt(extra.base_imponible_grav_no_grav ?? extra.mtoBIGravadaDGNG);
      const igvGravNoGrav = numFmt(extra.igv_grav_no_grav ?? extra.mtoIgvIpmDGNG);
      const baseNoGrav = numFmt(extra.base_imponible_no_grav ?? extra.mtoBIGravadaDNG);
      const igvNoGrav = numFmt(extra.igv_no_grav ?? extra.mtoIgvIpmDNG);
      const valorNoGrav = numFmt(extra.valor_adq_no_grav ?? extra.mtoValorAdqNG);
      const isc = numFmt(extra.isc ?? extra.mtoISC);
      const icbper = numFmt(extra.icbper ?? extra.mtoIcbper);
      const otrosTrib = numFmt(extra.otros_tributos ?? extra.mtoOtrosTrib);
      const totalCp = numFmt(c.monto_total);

      const camposLibres = Array.isArray(extra.campos_libres)
        ? extra.campos_libres.map((x) => String(x || ''))
        : (extra.campos_libres ? [String(extra.campos_libres)] : []);

      const rawSerie = String(c.serie || '').trim().toUpperCase();
      const tipoCdp = String(c.tipo_comprobante || '01').padStart(2, '0');
      const serieFmt = /^\d{1,3}$/.test(rawSerie) && ['01', '03', '04', '07', '08', '12', '87', '88'].includes(tipoCdp)
        ? rawSerie.padStart(4, '0')
        : rawSerie;

      if (isRvie) {
        return [
          cliente.ruc || '',
          cliente.razon_social || '',
          cleanPeriod,
          c.cod_car || '',
          fEmi,
          fVcto,
          tipoCdp,
          serieFmt,
          c.numero || '',
          extra.nro_final_rango || '',
          c.tipo_doc_identidad || '6',
          c.emisor_ruc || '',
          c.emisor_razon_social || '',
          numFmt(extra.valor_fact_expo),
          baseGrav,
          numFmt(extra.dscto_base_imp),
          igvGrav,
          numFmt(extra.dscto_igv),
          numFmt(extra.mto_exonerado),
          numFmt(extra.mto_inafecto),
          isc,
          '0.00',
          '0.00',
          icbper,
          otrosTrib,
          totalCp,
          moneda,
          tc,
          fMod,
          extra.tipo_cp_mod || '',
          extra.serie_cp_mod || '',
          extra.nro_cp_mod || '',
          extra.id_proyecto || '',
          extra.tipo_nota || '',
          extra.est_comp || '1',
          numFmt(extra.valor_fob_embarcado),
          numFmt(extra.valor_op_gratuitas),
          extra.tipo_operacion || '',
          extra.dam_cp || '',
          '',
          ...camposLibres
        ].join('|');
      }

      // Formato oficial RCE (41 columnas estándar + campos libres opcionales)
      return [
        cliente.ruc || '',
        cliente.razon_social || '',
        cleanPeriod,
        c.cod_car || '',
        fEmi,
        fVcto,
        tipoCdp,
        serieFmt,
        extra.anio_emision || '',
        c.numero || '',
        extra.nro_final_rango || '',
        c.tipo_doc_identidad || '6',
        c.emisor_ruc || '',
        c.emisor_razon_social || '',
        baseGrav,
        igvGrav,
        baseGravNoGrav,
        igvGravNoGrav,
        baseNoGrav,
        igvNoGrav,
        valorNoGrav,
        isc,
        icbper,
        otrosTrib,
        totalCp,
        moneda,
        tc,
        fMod,
        extra.tipo_cp_mod || '',
        extra.serie_cp_mod || '',
        extra.cod_dam_dsi || '',
        extra.nro_cp_mod || '',
        extra.clasif_bss_sss || '',
        extra.id_proyecto || '',
        extra.porc_participacion || '',
        extra.imb || '',
        extra.car_orig_ind || '',
        extra.detraccion || '',
        extra.tipo_nota || '',
        extra.est_comp || '',
        extra.incal || '',
        ...camposLibres
      ].join('|');
    }).join('\r\n');
  }

  /**
   * Construye un Error estructurado a partir de respuestas HTTP fallidas de TUS.io SUNAT
   */
  static _crearErrorTus(status, url, bodyText, fase, debugMeta = {}) {
    let data = {};
    try {
      data = JSON.parse(bodyText);
    } catch {
      data = { raw: bodyText };
    }
    const rawMsg = typeof data.raw === 'string' && data.raw.trim() ? data.raw.trim() : '';
    const msg = data.msg || data.message || data.errors?.[0]?.msg || rawMsg || `HTTP ${status}`;
    const err = new Error(`Error TUS ${fase} SUNAT (${status}): ${msg}`);
    err.status = status;
    err.url = url;
    err.data = { ...data, ...debugMeta };
    return err;
  }

  /**
   * Extrae numTicket y cuerpo parseado desde la respuesta final de TUS.io SUNAT
   */
  static _parsearTicketTus(rawText = '') {
    let numTicket = String(rawText || '').trim().replace(/^"|"$/g, '');
    let rawParsed = rawText;
    try {
      rawParsed = JSON.parse(rawText);
      if (typeof rawParsed === 'object' && rawParsed !== null) {
        numTicket = rawParsed.numTicket || rawParsed.ticket || numTicket;
      } else if (typeof rawParsed === 'string' || typeof rawParsed === 'number') {
        numTicket = String(rawParsed);
      }
    } catch { }
    return { numTicket: numTicket || null, rawParsed };
  }

  /**
   * Cliente protocolo TUS.io (Manual v22 Sección 6 y Anexo IV) para carga ZIP a SUNAT SIRE
   * Endpoints:
   * - Propuesta (5.3, 5.6, 5.8, 5.9): /libros/rvierce/receptorpropuesta/web/propuesta/upload
   * - Preliminar (5.5, 5.7):         /libros/rvierce/receptorpreliminar/web/preliminar/upload
   */
  static async subirArchivoTus({
    token,
    uploadCreationUrl,
    zipBuffer,
    filename,
    nomArchivoImportacion = null,
    ruc,
    periodo,
    codProceso,
    codLibro = '080000',
    codTipoCorrelativo = '01',
    codOrigenEnvio = '2',
    filetype = 'application/zip',
    timeoutMs = 30000
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para carga TUS.io.');

    const buffer = Buffer.isBuffer(zipBuffer) ? zipBuffer : Buffer.from(zipBuffer || []);
    if (buffer.length === 0) {
      const err = new Error('El archivo ZIP para enviar a SUNAT está vacío (0 bytes).');
      err.status = 422;
      throw err;
    }
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      const err = new Error('El payload binario generado para TUS SUNAT no tiene cabecera ZIP válida.');
      err.status = 422;
      throw err;
    }

    const rucClean = String(ruc || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(rucClean)) {
      const err = new Error(`RUC inválido para carga TUS SUNAT: "${ruc || ''}". Se requieren 11 dígitos.`);
      err.status = 422;
      throw err;
    }

    const periodoClean = String(periodo || '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(periodoClean)) {
      const err = new Error(`Periodo tributario inválido para carga TUS SUNAT: "${periodo || ''}". Formato requerido: AAAAMM.`);
      err.status = 422;
      throw err;
    }

    const filenameClean = String(filename || '').trim();
    if (!/\.zip$/i.test(filenameClean)) {
      const err = new Error(`Nombre de archivo TUS inválido ("${filenameClean}"). Debe terminar en .zip.`);
      err.status = 422;
      throw err;
    }

    const nomImportacion = String(nomArchivoImportacion || filenameClean).trim();
    const codProcesoStr = String(codProceso || '').trim();
    const codLibroStr = String(codLibro || '080000').trim();
    const debugMeta = {
      archivoEnviado: filenameClean,
      nomArchivoImportacion: nomImportacion,
      codProceso: codProcesoStr,
      codLibro: codLibroStr
    };

    const metadata = {
      filename: filenameClean,
      filetype: String(filetype || 'application/zip').trim(),
      numRuc: rucClean,
      perTributario: periodoClean,
      codOrigenEnvio: String(codOrigenEnvio || '2').trim(),
      codProceso: codProcesoStr,
      codTipoCorrelativo: String(codTipoCorrelativo || '01').trim(),
      nomArchivoImportacion: nomImportacion,
      codLibro: codLibroStr
    };

    const TusUpload = tus.Upload || tus.default?.Upload;
    if (!TusUpload) {
      throw new Error('No se pudo inicializar tus-js-client (Upload no disponible).');
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let lastStatus = 200;
      let lastBody = '';
      let lastMethod = 'POST';
      let lastUrl = uploadCreationUrl;

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      };

      const finishResolve = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };

      const upload = new TusUpload(Readable.from(buffer), {
        endpoint: uploadCreationUrl,
        uploadSize: buffer.length,
        chunkSize: 2 * 1024 * 1024,
        retryDelays: null,
        storeFingerprintForResuming: false,
        headers: {
          Authorization: `Bearer ${token}`
        },
        metadata,
        onBeforeRequest: (req) => {
          lastMethod = req.getMethod();
          lastUrl = req.getURL();
          if (lastMethod === 'PATCH') {
            console.log('patchUrl', lastUrl);
            console.log('patchFilename', filenameClean, 'nomArchivoImportacion', nomImportacion);
          }
        },
        onAfterResponse: (req, res) => {
          lastMethod = req.getMethod();
          lastUrl = req.getURL();
          lastStatus = res.getStatus();
          lastBody = res.getBody() || '';
          if (lastMethod === 'PATCH') {
            console.log('lastStatus', lastStatus);
            console.log('lastBody', lastBody);
          }
        },
        onError: (err) => {
          const resObj = err?.originalResponse;
          const status = resObj?.getStatus?.() || lastStatus || 500;
          const bodyText = resObj?.getBody?.() || lastBody || err?.message || '';
          const reqUrl = err?.originalRequest?.getURL?.() || lastUrl || uploadCreationUrl;
          const reqMethod = err?.originalRequest?.getMethod?.() || lastMethod;
          const fase = reqMethod === 'POST' ? 'creación' : 'carga';
          finishReject(this._crearErrorTus(status, reqUrl, bodyText, fase, debugMeta));
        },
        onSuccess: () => {
          const { numTicket, rawParsed } = this._parsearTicketTus(lastBody);
          console.log('numTicket', numTicket)
          finishResolve({
            success: true,
            urlConsultada: uploadCreationUrl,
            uploadLocation: upload.url || lastUrl,
            statusHttp: lastStatus || 200,
            numTicket,
            filename: filenameClean,
            raw: rawParsed
          });
        }
      });

      const timer = setTimeout(() => {
        try { upload.abort(); } catch { }
        const timeoutErr = new Error(`Tiempo de espera agotado en carga TUS SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = uploadCreationUrl;
        finishReject(timeoutErr);
      }, timeoutMs);

      upload.start();
    });
  }

  /**
   * 5.9 / 5.7 Importar nuevos comprobantes en Propuesta (codProceso=1) o Preliminar (codProceso=4) vía TUS.io
   */
  static async importarComprobantesTus({
    token,
    ruc,
    periodo,
    tipoRegistro = 'RCE',
    fase = 'propuesta',
    txtContent,
    correlativo = null,
    ambiente = 'prod',
    timeoutMs = 30000
  }) {
    const cleanRuc = String(ruc || '').replace(/\D/g, '');
    const periodoClean = String(periodo).replace(/\D/g, '');
    const isPreliminar = String(fase).toLowerCase() === 'preliminar';
    const isRvie = String(tipoRegistro).toUpperCase() === 'RVIE';
    const codLibro = isRvie ? '140000' : '080000';
    const codProceso = isPreliminar ? '4' : '1';
    const rawCorr = correlativo !== null && correlativo !== undefined
      ? Number(String(correlativo).replace(/\D/g, ''))
      : Date.now();
    let corrNum = Number.isFinite(rawCorr) && rawCorr >= 1 ? rawCorr : Date.now();

    const domainBase = this.getDomainBase(ambiente);
    const endpointPath = isPreliminar
      ? '/v1/contribuyente/migeigv/libros/rvierce/receptorpreliminar/web/preliminar/upload'
      : '/v1/contribuyente/migeigv/libros/rvierce/receptorpropuesta/web/propuesta/upload';

    const tipoArchivo = isRvie ? 'CPF' : 'CP';
    let res;
    let lastErr;
    for (let intento = 0; intento < 3; intento++) {
      const corr = String(corrNum);
      const baseName = `${cleanRuc}-${tipoArchivo}-${periodoClean}-${corr}`;
      const zipBuffer = this.empaquetarTxtEnZip(`${baseName}.txt`, txtContent);
      try {
        res = await this.subirArchivoTus({
          token,
          uploadCreationUrl: `${domainBase}${endpointPath}`,
          zipBuffer,
          filename: `${baseName}.zip`,
          nomArchivoImportacion: `${baseName}.txt`,
          ruc: cleanRuc,
          periodo: periodoClean,
          codProceso,
          codLibro,
          ambiente,
          timeoutMs
        });
        break;
      } catch (err) {
        lastErr = err;
        const msg = `${err?.message || ''} ${err?.data?.raw || ''}`;
        const matchCorr = msg.match(/correlativo deber[ií]a de ser\s+(\d+)/i);
        if (err?.status === 422 && matchCorr) {
          corrNum = Number(matchCorr[1]);
          continue;
        }
        if (err?.status === 422 && /previamente enviado/i.test(msg)) {
          corrNum += 1;
          continue;
        }
        throw err;
      }
    }
    if (!res) throw lastErr;

    return {
      ...res,
      correlativoUsado: corrNum,
      fecRecepcion: new Date().toISOString(),
      mensaje: `Comprobantes enviados vía API SUNAT (${isPreliminar ? 'Preliminar 5.7' : 'Propuesta 5.9'}). Ticket: ${res.numTicket || 'N/A'}`
    };
  }

  /**
   * 5.8 Servicio Web Api incluir-excluir comprobantes de la propuesta (codProceso=55) vía TUS.io
   * accion: 'EXCLUIR' ('1') | 'INCLUIR' ('2')
   */
  static async incluirExcluirPropuestaTus({
    token,
    ruc,
    razonSocial = '',
    periodo,
    tipoRegistro = 'RCE',
    comprobantes = [],
    accion = 'EXCLUIR',
    correlativo = null,
    ambiente = 'prod',
    timeoutMs = 30000
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para incluir/excluir comprobantes.');
    if (!Array.isArray(comprobantes) || comprobantes.length === 0) {
      const err = new Error('Debe especificar al menos un comprobante para incluir/excluir en SUNAT.');
      err.status = 422;
      throw err;
    }

    const cleanRuc = String(ruc || '').replace(/\D/g, '');
    const periodoClean = String(periodo || '').replace(/\D/g, '');
    const isRvie = String(tipoRegistro || 'RCE').toUpperCase() === 'RVIE';
    const codLibro = isRvie ? '140000' : '080000';
    const tipoArchivo = isRvie ? 'RVIEINEX' : 'RCEINEX';
    const indicador = String(accion).toUpperCase() === 'INCLUIR' ? '2' : '1';

    const rawCorr = correlativo !== null && correlativo !== undefined
      ? Number(String(correlativo).replace(/\D/g, ''))
      : Date.now();
    let corrNum = Number.isFinite(rawCorr) && rawCorr >= 1 ? rawCorr : Date.now();

    // En 5.8 (RCEINEX / codProceso=55), SUNAT exige que solo vayan CAR (campo 4)
    // e indicador E/I ('1' excluir / '2' incluir, campo 37); el resto debe ir vacío (error 404).
    const txtContent = comprobantes
      .map((c) => {
        const totalCols = isRvie ? 40 : 41;
        const cols = Array(totalCols).fill('');
        cols[3] = String(c.cod_car || '');
        cols[36] = indicador;
        return cols.join('|');
      })
      .join('\r\n');

    const domainBase = this.getDomainBase(ambiente);
    const uploadCreationUrl = `${domainBase}/v1/contribuyente/migeigv/libros/rvierce/receptorpropuesta/web/propuesta/upload`;

    let res;
    let lastErr;
    for (let intento = 0; intento < 3; intento++) {
      const corr = String(corrNum);
      const baseName = `${cleanRuc}-${tipoArchivo}-${periodoClean}-${corr}`;
      const zipBuffer = this.empaquetarTxtEnZip(`${baseName}.txt`, txtContent);
      try {
        res = await this.subirArchivoTus({
          token,
          uploadCreationUrl,
          zipBuffer,
          filename: `${baseName}.zip`,
          nomArchivoImportacion: `${baseName}.txt`,
          ruc: cleanRuc,
          periodo: periodoClean,
          codOrigenEnvio: '2',
          codProceso: '55',
          codTipoCorrelativo: '01',
          codLibro,
          ambiente,
          timeoutMs
        });
        break;
      } catch (err) {
        lastErr = err;
        const msg = `${err?.message || ''} ${err?.data?.raw || ''}`;
        const matchCorr = msg.match(/correlativo deber[ií]a de ser\s+(\d+)/i);
        if (err?.status === 422 && matchCorr) {
          corrNum = Number(matchCorr[1]);
          continue;
        }
        if (err?.status === 422 && /previamente enviado/i.test(msg)) {
          corrNum += 1;
          continue;
        }
        throw err;
      }
    }
    if (!res) throw lastErr;

    return {
      ...res,
      correlativoUsado: corrNum,
      accion: indicador === '2' ? 'INCLUIR' : 'EXCLUIR',
      fecRecepcion: new Date().toISOString(),
      mensaje: `Comprobante(s) ${indicador === '2' ? 'reincorporados (incluidos)' : 'excluidos'} en SUNAT SIRE (5.8). Ticket: ${res.numTicket || 'N/A'}`
    };
  }

  /**
   * 5.3 Servicio Web Api importar reemplazo de la propuesta (Manual v22 p. 41-42) vía TUS.io
   */
  static async reemplazarPropuesta({
    token,
    ruc,
    periodo,
    tipoRegistro = 'RCE',
    archivoNombre,
    txtContent = '',
    contenidoBase64 = '',
    ambiente = 'prod',
    timeoutMs = 30000
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para Reemplazar Propuesta.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    const isRvie = String(tipoRegistro).toUpperCase() === 'RVIE';
    const codLibro = isRvie ? '140000' : '080000';
    const codLibroArchivo = isRvie ? '140400' : '080400';
    const cleanRuc = String(ruc || '').trim();
    const defaultTxtName = `LE${cleanRuc}${periodoClean}00${codLibroArchivo}021112.txt`;
    const zipFilename = archivoNombre && String(archivoNombre).endsWith('.zip')
      ? String(archivoNombre)
      : defaultTxtName.replace(/\.txt$/i, '.zip');

    let zipBuffer;
    if (contenidoBase64) {
      const rawBuf = Buffer.from(contenidoBase64, 'base64');
      const isZip = rawBuf.length >= 4 && rawBuf[0] === 0x50 && rawBuf[1] === 0x4b;
      zipBuffer = isZip ? rawBuf : this.empaquetarTxtEnZip(zipFilename.replace(/\.zip$/i, '.txt'), rawBuf.toString('utf8'));
    } else {
      zipBuffer = this.empaquetarTxtEnZip(zipFilename.replace(/\.zip$/i, '.txt'), txtContent);
    }

    const domainBase = this.getDomainBase(ambiente);
    const uploadCreationUrl = `${domainBase}/v1/contribuyente/migeigv/libros/rvierce/receptorpropuesta/web/propuesta/upload`;

    const res = await this.subirArchivoTus({
      token,
      uploadCreationUrl,
      zipBuffer,
      filename: zipFilename,
      ruc: cleanRuc,
      periodo: periodoClean,
      codProceso: '61',
      codLibro,
      timeoutMs
    });

    return {
      ...res,
      fecRecepcion: new Date().toISOString(),
      mensaje: `Reemplazo de propuesta ${tipoRegistro} enviado vía TUS SUNAT. Ticket: ${res.numTicket || 'N/A'}`
    };
  }

  /**
   * 5.15 / 5.16 Eliminar comprobante en SUNAT (Propuesta DELETE / Preliminar POST) (Manual v22 p. 57-60)
   */
  static async eliminarComprobanteSunat({
    token,
    periodo,
    comprobantes = [],
    fase = 'propuesta',
    tipoRegistro = 'RCE',
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para eliminar comprobante.');
    if (!Array.isArray(comprobantes) || comprobantes.length === 0) {
      const err = new Error('Debe especificar al menos un comprobante para eliminar en SUNAT.');
      err.status = 422;
      throw err;
    }

    const periodoClean = String(periodo).replace(/\D/g, '');
    const libroPath = String(tipoRegistro).toUpperCase() === 'RVIE' ? 'rvie' : 'rce';
    const isPreliminar = String(fase).toLowerCase() === 'preliminar';
    const domainBase = this.getDomainBase(ambiente);

    const url = isPreliminar
      ? `${domainBase}/v1/contribuyente/migeigv/libros/${libroPath}/preliminar/web/comprobanteslibroscompras/${periodoClean}/eliminacomprobante`
      : `${domainBase}/v1/contribuyente/migeigv/libros/${libroPath}/propuesta/web/propuestarce/${periodoClean}`;

    const method = isPreliminar ? 'POST' : 'DELETE';
    const bodyPayload = comprobantes.map(c => ({
      codCar: String(c.codCar || c.cod_car || ''),
      codTipoCDP: String(c.codTipoCDP || c.tipo_comprobante || '01'),
      numSerieCDP: String(c.numSerieCDP || c.serie || ''),
      numCDP: String(c.numCDP || c.numero || '')
    }));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal
      });

      clearTimeout(timer);
      const responseText = await response.text();
      let data = {};
      try { data = JSON.parse(responseText); } catch { data = { raw: responseText }; }

      if (!response.ok) {
        const errorDesc = data.errors?.[0]?.msg || data.msg || data.message || `HTTP ${response.status}`;
        const err = new Error(`Error eliminando comprobante en SUNAT (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al eliminar comprobante en SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * 5.4 Servicio Web Api registrar preliminar (Manual v22 p. 42-43)
   * POST /v1/contribuyente/migeigv/libros/{rce|rvie}/preliminar/web/registroslibros/{perTributario}/registrapreliminares
   */
  static async registrarPreliminar({
    token,
    periodo,
    tipoRegistro = 'RCE',
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para Registrar Preliminar.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    const libroPath = tipoRegistro.toUpperCase() === 'RVIE' ? 'rvie' : 'rce';
    const domainBase = this.getDomainBase(ambiente);
    const url = `${domainBase}/v1/contribuyente/migeigv/libros/${libroPath}/preliminar/web/registroslibros/${periodoClean}/registrapreliminares`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        signal: controller.signal
      });

      clearTimeout(timer);
      const responseText = await response.text();
      let data = {};
      try {
        data = JSON.parse(responseText);
      } catch {
        data = { raw: responseText };
      }

      if (!response.ok) {
        const errorDesc = data.message || data.error || data.desError || `HTTP ${response.status}`;
        const err = new Error(`Error en SUNAT Registrar Preliminar (${response.status}): ${errorDesc}`);
        err.status = response.status;
        err.url = url;
        err.data = data;
        throw err;
      }

      return {
        success: true,
        urlConsultada: url,
        statusHttp: response.status,
        numTicket: data.numTicket || data.ticket || null,
        numConstancia: data.numConstancia || null,
        fecGeneracion: data.fecGeneracion || new Date().toISOString(),
        codEstado: data.codEstado || null,
        desEstado: data.desEstado || null,
        mensaje: data.mensaje || `Registro Preliminar de ${tipoRegistro === 'RCE' ? 'Compras (RCE)' : 'Ventas (RVIE)'} enviado a SUNAT.`,
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al registrar preliminar en SUNAT (${timeoutMs / 1000}s).`);
        timeoutErr.code = 'ETIMEDOUT';
        timeoutErr.url = url;
        throw timeoutErr;
      }
      throw err;
    }
  }

  /**
   * Prueba integral de conectividad OAuth 2.0 y API SIRE con las credenciales del cliente
   */
  static async probarConexion({ clientId, clientSecret, ruc, usuarioSol, claveSol, ambiente = 'prod' }) {
    if (!clientId || !clientSecret) {
      return {
        conectado: false,
        modo: 'SIN_CREDENCIALES_API',
        mensaje: 'El cliente no tiene registrado Client ID y Client Secret de la API SUNAT en Gestión de Clientes.',
        faltantes: ['sunat_client_id', 'sunat_client_secret']
      };
    }

    if (!ruc || !usuarioSol || !claveSol) {
      return {
        conectado: false,
        modo: 'SIN_CREDENCIALES_SOL',
        mensaje: 'Faltan credenciales SOL del contribuyente (RUC, Usuario SOL o Clave SOL).',
        faltantes: ['usuario_sol', 'clave_sol']
      };
    }

    try {
      const auth = await this.solicitarToken({
        clientId,
        clientSecret,
        ruc,
        usuarioSol,
        claveSol,
        timeoutMs: 6000
      });

      return {
        conectado: true,
        modo: 'API_SUNAT_OFICIAL',
        mensaje: 'Conexión exitosa con el servicio Web API SUNAT SIRE. Credenciales SOL y OAuth 2.0 validadas.',
        ambiente: ambiente,
        tokenValidoHasta: auth.expiresAt.toISOString(),
        expiresInSegundos: auth.expiresIn
      };
    } catch (err) {
      return {
        conectado: false,
        modo: 'ERROR_CONEXION_SUNAT',
        mensaje: `No se pudo conectar a la API SUNAT: ${err.message}`,
        error: err.message,
        codigoHttp: err.status || null
      };
    }
  }

  /**
   * Normaliza un comprobante recibido de la API oficial de SUNAT SIRE
   * a la estructura estándar de base de datos de ContaTask
   */
  static normalizarComprobante(raw, { tipoRegistro = 'RCE', clienteRuc = '', defaultPeriodo = '' } = {}) {
    // 1. Tipo de comprobante (01=Factura, 03=Boleta, 07=NC, 08=ND, 14=Servicios)
    const tipoCpe = String(raw.codTipoCDP || raw.codTipoCpe || raw.codTpCpe || raw.tipoComprobante || '01').padStart(2, '0');

    // 2. Serie y Número
    const serie = String(raw.numSerieCDP || raw.numSerieCpe || raw.numSerie || raw.serie || 'F001').trim().toUpperCase();
    const numero = String(raw.numCDP || raw.numCpe || raw.numero || raw.numCorrelativo || '00000001').trim();

    // 3. RUC y Razón Social de la contraparte
    let emisorRuc = raw.numDocIdentidadProveedor || raw.numRuc || raw.numDocIdentidad || raw.emisorRuc || raw.numDocEmisor;
    let emisorRazon = raw.nomRazonSocialProveedor || raw.nomRazonSocial || raw.razonSocial || raw.desRazonSocial || raw.nomEmisor || raw.nomAdquirente;

    if (tipoRegistro === 'RVIE') {
      // En ventas, el emisor es la MYPE y el cliente adquirente es la contraparte
      emisorRuc = raw.numDocIdentidadReceptor || raw.numDocAdquirente || raw.numDocIdentidad || raw.adquirenteRuc || emisorRuc || '00000000000';
      emisorRazon = raw.nomRazonSocialReceptor || raw.nomAdquirente || raw.razonSocialAdquirente || emisorRazon || 'CLIENTE LOCAL';
    } else {
      emisorRuc = emisorRuc || '20100012345';
      emisorRazon = emisorRazon || 'PROVEEDOR SUNAT S.A.C.';
    }

    // 4. Fechas
    const fechaEmision = String(raw.fecEmision || raw.fechaEmision || `${defaultPeriodo || '2026-08'}-10`).split('T')[0];
    const rawVcto = raw.fecVencPag || raw.fecVenc || raw.fechaVcto || raw.fecVencimiento;
    const fechaVcto = rawVcto ? String(rawVcto).split('T')[0] : null;

    // 5. Moneda y Tipo de cambio
    const moneda = String(raw.codMoneda || raw.moneda || 'PEN').toUpperCase();
    const tipoCambio = Number(raw.tipoCambio || raw.tipCambio || raw.mtoTipoCambio || 1.000);

    // 6. Importes numéricos (soporta respuesta plana y objeto anidado 'montos')
    const montos = raw.montos || raw;
    const baseImponible = Number(
      montos.mtoBIGravadaDG ?? montos.mtoBiGravada ?? montos.baseImponible ?? montos.mtoBi ?? montos.mtoValFactExpo ?? montos.mtoValFactExportacion ?? 0
    );
    const igv = Number(montos.mtoIgvIpmDG ?? montos.mtoIgv ?? montos.igv ?? 0);
    const montoTotal = Number(montos.mtoTotalCp ?? montos.mtoTotal ?? montos.total ?? montos.mtoImporteTotal ?? (baseImponible + igv));

    // 7. CAR (Código de Anotación de Registro)
    const codCar = raw.codCar || raw.car || raw.codCAR || null;

    return {
      tipo_comprobante: tipoCpe,
      serie,
      numero,
      emisor_ruc: String(emisorRuc).replace(/\D/g, '').slice(0, 11),
      emisor_razon_social: String(emisorRazon).slice(0, 255),
      fecha_emision: fechaEmision,
      fecha_vcto: fechaVcto,
      moneda,
      tipo_cambio: isNaN(tipoCambio) || tipoCambio <= 0 ? 1.000 : tipoCambio,
      base_imponible: Math.round(baseImponible * 100) / 100,
      igv: Math.round(igv * 100) / 100,
      monto_total: Math.round(montoTotal * 100) / 100,
      cod_car: codCar
    };
  }

  /**
   * Parsea un archivo TXT (pipe '|') o CSV descargado del SIRE SUNAT (5.32) a comprobantes normalizados.
   */
  static parsearArchivoPropuestaSire(contenidoTexto, { tipoRegistro = 'RCE', clienteRuc = '', defaultPeriodo = '' } = {}) {
    if (!contenidoTexto || typeof contenidoTexto !== 'string') return [];

    const limpio = contenidoTexto.replace(/^\uFEFF/, '').trim();
    if (!limpio) return [];

    const lineas = limpio.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lineas.length === 0) return [];

    const sample = lineas[0];
    const delimitador = sample.includes('|') ? '|' : (sample.includes(';') ? ';' : ',');
    const splitLinea = (linea) => linea.split(delimitador).map(c => c.trim().replace(/^"|"$/g, ''));

    const primeraFila = splitLinea(lineas[0]);
    const normalizarHeader = (h) => h.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const tieneCabecera = primeraFila.some(col => {
      const n = normalizarHeader(col);
      return n.includes('car sunat') || n.includes('fecha de emision') || n === 'ruc' || n.includes('tipo cp');
    });

    const headers = tieneCabecera ? primeraFila.map(normalizarHeader) : null;
    const filasDatos = tieneCabecera ? lineas.slice(1) : lineas;

    const findIdx = (patterns) => {
      if (!headers) return -1;
      for (const pat of patterns) {
        const idx = headers.findIndex(h => h.includes(pat));
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const parseFecha = (val) => {
      if (!val) return null;
      const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(val.trim());
      if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
      if (/^\d{4}-\d{2}-\d{2}/.test(val.trim())) return val.trim().slice(0, 10);
      return null;
    };

    const toNum = (val) => {
      if (val === undefined || val === null || val === '') return 0;
      const n = Number(String(val).replace(/,/g, ''));
      return Number.isFinite(n) ? n : 0;
    };

    const isRce = tipoRegistro.toUpperCase() === 'RCE';
    const idxCar = findIdx(['car sunat', 'codcar']);
    const idxFecEmi = findIdx(['fecha de emision', 'fecemision']);
    const idxFecVcto = findIdx(['fecha vcto', 'fecvcto']);
    const idxTipoCdp = findIdx(['tipo cp/doc', 'tipo cdp', 'codtipocdp']);
    const idxSerie = findIdx(['serie del cdp', 'serie']);
    const idxNumero = findIdx(['nro cp o doc', 'nro inicial', 'numcdp']);
    const idxDocContraparte = findIdx(['nro doc identidad', 'numdocidentidad']);
    const idxRazonContraparte = findIdx(['apellidos nombres', 'razon social proveedor', 'razon social']);
    const idxBi = findIdx(['bi gravado dg', 'bi gravada']);
    const idxIgv = findIdx(['igv / ipm dg', 'igv / ipm', 'igv']);
    const idxTotal = findIdx(['total cp', 'mto total']);
    const idxMoneda = findIdx(['moneda']);
    const idxTc = findIdx(['tipo de cambio', 'tipo cambio']);

    const comprobantes = [];
    for (const linea of filasDatos) {
      const cols = splitLinea(linea);
      if (cols.length < 10) continue;

      const codCar = (idxCar >= 0 ? cols[idxCar] : cols[3]) || null;
      const fecEmision = parseFecha(idxFecEmi >= 0 ? cols[idxFecEmi] : cols[4]);
      const fecVcto = parseFecha(idxFecVcto >= 0 ? cols[idxFecVcto] : cols[5]);
      const codTipoCDP = (idxTipoCdp >= 0 ? cols[idxTipoCdp] : cols[6]) || '01';
      const numSerieCDP = (idxSerie >= 0 ? cols[idxSerie] : cols[7]) || 'F001';
      const anioEmision = !isRce ? '' : (cols[8] || '');
      const numCDP = (idxNumero >= 0 ? cols[idxNumero] : cols[isRce ? 9 : 8]) || '1';
      const nroFinalRango = cols[isRce ? 10 : 9] || '';
      const tipoDocIdentidad = (cols[isRce ? 11 : 10] || '6').trim() || '6';
      const numDoc = idxDocContraparte >= 0 ? cols[idxDocContraparte] : cols[isRce ? 12 : 11];
      const razon = idxRazonContraparte >= 0 ? cols[idxRazonContraparte] : cols[isRce ? 13 : 12];
      const bi = toNum(idxBi >= 0 ? cols[idxBi] : cols[14]);
      const igv = toNum(idxIgv >= 0 ? cols[idxIgv] : cols[isRce ? 15 : 16]);
      const rawTotal = idxTotal >= 0 ? toNum(cols[idxTotal]) : toNum(cols[isRce ? 24 : 23]);
      const total = rawTotal > 0 ? rawTotal : Math.round((bi + igv) * 100) / 100;
      const moneda = (idxMoneda >= 0 ? cols[idxMoneda] : cols[isRce ? 25 : 24]) || 'PEN';
      const tc = toNum(idxTc >= 0 ? cols[idxTc] : cols[isRce ? 26 : 25]) || 1;

      const norm = this.normalizarComprobante(
        {
          codTipoCDP,
          numSerieCDP,
          numCDP,
          numDocIdentidadProveedor: numDoc,
          nomRazonSocialProveedor: razon,
          numDocIdentidadReceptor: numDoc,
          nomRazonSocialReceptor: razon,
          fecEmision: fecEmision || `${defaultPeriodo || '2026-08'}-10`,
          fecVencPag: fecVcto,
          codMoneda: /^[A-Z]{3}$/i.test(moneda) ? moneda : 'PEN',
          tipoCambio: tc,
          baseImponible: bi,
          igv,
          total,
          codCar
        },
        { tipoRegistro, clienteRuc, defaultPeriodo }
      );

      norm.tipo_doc_identidad = tipoDocIdentidad;
      if (isRce) {
        norm.datos_adicionales = {
          anio_emision: anioEmision || undefined,
          nro_final_rango: nroFinalRango || undefined,
          base_imponible_grav_no_grav: toNum(cols[16]) || undefined,
          igv_grav_no_grav: toNum(cols[17]) || undefined,
          base_imponible_no_grav: toNum(cols[18]) || undefined,
          igv_no_grav: toNum(cols[19]) || undefined,
          valor_adq_no_grav: toNum(cols[20]) || undefined,
          isc: toNum(cols[21]) || undefined,
          icbper: toNum(cols[22]) || undefined,
          otros_tributos: toNum(cols[23]) || undefined,
          fecha_emision_mod: cols[27] || undefined,
          tipo_cp_mod: cols[28] || undefined,
          serie_cp_mod: cols[29] || undefined,
          cod_dam_dsi: cols[30] || undefined,
          nro_cp_mod: cols[31] || undefined,
          clasif_bss_sss: cols[32] || undefined,
          id_proyecto: cols[33] || undefined,
          porc_participacion: cols[34] || undefined,
          imb: cols[35] || undefined,
          car_orig_ind: cols[36] || undefined,
          detraccion: cols[37] || undefined,
          tipo_nota: cols[38] || undefined,
          est_comp: cols[39] || undefined,
          incal: cols[40] || undefined,
          campos_libres: cols.length > 41 ? cols.slice(41).filter(Boolean) : undefined
        };
      }
      comprobantes.push(norm);
    }

    return comprobantes;
  }
}
