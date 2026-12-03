import AdmZip from 'adm-zip';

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
   * Funcionalidad 2 (Oficial SUNAT): Reemplazar Propuesta
   */
  static async reemplazarPropuesta({
    token,
    periodo,
    tipoRegistro = 'RCE',
    archivoNombre,
    contenidoBase64,
    totalComprobantes = 0,
    ambiente = 'prod',
    timeoutMs = this.DEFAULT_TIMEOUT_MS
  }) {
    if (!token) throw new Error('Token de acceso SUNAT requerido para Reemplazar Propuesta.');

    const periodoClean = String(periodo).replace(/\D/g, '');
    const endpointTipo = tipoRegistro.toUpperCase() === 'RCE' ? 'compras' : 'ventas';
    const baseUrl = this.getBaseSireUrl(ambiente);
    const url = `${baseUrl}/${endpointTipo}/propuesta/${periodoClean}/reemplazar-propuesta`;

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
        body: JSON.stringify({
          nomArchivo: archivoNombre || `LE${periodoClean}00${tipoRegistro === 'RCE' ? '080400' : '140400'}001111.zip`,
          arcContenido: contenidoBase64 || '',
          cntFilas: totalComprobantes
        }),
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
        const err = new Error(`Error en SUNAT Reemplazar Propuesta (${response.status}): ${errorDesc}`);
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
        mensaje: data.mensaje || `Estructura de reemplazo de ${tipoRegistro === 'RCE' ? 'Compras (RCE)' : 'Ventas (RVIE)'} enviada a SUNAT.`,
        raw: data
      };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        const timeoutErr = new Error(`Tiempo de espera agotado al reemplazar propuesta en SUNAT (${timeoutMs / 1000}s).`);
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
      const numCDP = (idxNumero >= 0 ? cols[idxNumero] : cols[isRce ? 9 : 8]) || '1';
      const numDoc = idxDocContraparte >= 0 ? cols[idxDocContraparte] : cols[isRce ? 12 : 11];
      const razon = idxRazonContraparte >= 0 ? cols[idxRazonContraparte] : cols[isRce ? 13 : 12];
      const bi = toNum(idxBi >= 0 ? cols[idxBi] : cols[14]);
      const igv = toNum(idxIgv >= 0 ? cols[idxIgv] : cols[isRce ? 15 : 16]);
      const rawTotal = idxTotal >= 0 ? toNum(cols[idxTotal]) : toNum(cols[isRce ? 24 : 23]);
      const total = rawTotal > 0 ? rawTotal : Math.round((bi + igv) * 100) / 100;
      const moneda = (idxMoneda >= 0 ? cols[idxMoneda] : cols[isRce ? 25 : 24]) || 'PEN';
      const tc = toNum(idxTc >= 0 ? cols[idxTc] : cols[isRce ? 26 : 25]) || 1;

      comprobantes.push(
        this.normalizarComprobante(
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
        )
      );
    }

    return comprobantes;
  }
}
