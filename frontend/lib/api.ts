const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export interface Usuario {
  id: number;
  nombre: string;
  email: string;
  rol: "CONTADOR" | "CLIENTE";
  ruc?: string;
  empresaNombre?: string;
  empresa_nombre?: string;
  telefono?: string;
  colegiatura?: string;
  cargoTitulo?: string;
  cargo_titulo?: string;
  direccionEstudio?: string;
  direccion_estudio?: string;
  pieFirma?: string;
  pie_firma?: string;
  mfa_enabled?: boolean;
}

export interface LoginResponse {
  success?: boolean;
  message?: string;
  token?: string;
  usuario?: Usuario;
  mfaRequired?: boolean;
  mfaToken?: string;
  email?: string;
  nombre?: string;
}

export interface MfaStatusResponse {
  mfaEnabled: boolean;
  mfaVerifiedAt: string | null;
  remainingRecoveryCodes: number;
}

export interface MfaSetupResponse {
  secret: string;
  manualKey: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  accountName: string;
  issuer: string;
}

export interface MfaVerifyResponse {
  message: string;
  mfaEnabled: boolean;
  recoveryCodes: string[];
}

export interface Cliente {
  id: number;
  ruc: string;
  razon_social: string;
  nombre_comercial?: string;
  regimen_tributario: string;
  contacto_nombre?: string;
  email: string;
  celular: string;
  direccion?: string;
  activo?: boolean;
  usuario_sol?: string;
  clave_sol?: string;
  tiene_clave_sol?: boolean;
  sunat_client_id?: string;
  sunat_client_secret?: string;
  tiene_sunat_client_secret?: boolean;
  sunat_estado_conexion?: "NO_CONFIGURADO" | "PENDIENTE_VALIDACION" | "CONECTADO" | "ERROR";
  sunat_token_expires_at?: string;
  sunat_ultimo_acceso?: string;
  sunat_ultimo_error?: string;
  total_transacciones?: number;
  pendientes_sustento?: number;
  validados?: number;
  monto_bancarizacion?: number;
}

export interface Transaccion {
  id: number;
  cliente_id: number;
  periodo: string;
  tipo_operacion: string;
  comprobante_tipo: string;
  numero_comprobante?: string;
  emisor_ruc?: string;
  emisor_razon_social?: string;
  fecha_emision: string;
  moneda: string;
  monto_total: number;
  monto_igv: number;
  requiere_bancarizacion: number;
  estado_sustento: "INFORMACION_INCOMPLETA" | "SUSTENTO_RECIBIDO" | "VALIDADO" | "RECHAZADO";
  observaciones?: string;
  cliente_razon_social?: string;
  cliente_ruc?: string;
  total_documentos?: number;
  ultimo_documento_id?: number;
  ultimo_documento_nombre?: string;
}

export interface DocumentoSustento {
  id: number;
  transaccion_id: number;
  nombre_archivo: string;
  nombre_original: string;
  ruta_archivo: string;
  mime_type: string;
  tamano_bytes: number;
  estado_revision: "PENDIENTE" | "APROBADO" | "RECHAZADO";
  motivo_rechazo?: string;
  fecha_subida: string;
}

export interface BulkUploadDetail {
  nombreOriginal: string;
  transaccionId: number | null;
  comprobante?: string;
  documentoId?: number;
  estado: "EXITO" | "ERROR";
  nuevoEstado?: string;
  error?: string;
}

export interface BulkUploadResponse {
  success: boolean;
  message: string;
  total: number;
  subidos: number;
  fallidos: number;
  detalles: BulkUploadDetail[];
}

export interface Notificacion {
  id: number;
  cliente_id: number;
  transaccion_id?: number;
  canal: "WHATSAPP" | "EMAIL";
  destinatario: string;
  asunto?: string;
  mensaje: string;
  estado: "ENVIADO" | "FALLIDO" | "RESPALDO_ENVIADO";
  error_log?: string;
  fecha_envio: string;
  cliente_razon_social?: string;
}

export interface HistorialAuditoria {
  id: number;
  transaccion_id: number;
  usuario_id: number;
  accion: string;
  estado_anterior?: string;
  estado_nuevo?: string;
  motivo?: string;
  fecha: string;
  usuario_nombre?: string;
}

// Funciones de gestión de token
export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("contatask_token");
}

export function setToken(token: string) {
  if (typeof window !== "undefined") {
    localStorage.setItem("contatask_token", token);
    localStorage.setItem("contatask_last_activity", Date.now().toString());
  }
}

export function clearSession() {
  if (typeof window !== "undefined") {
    localStorage.removeItem("contatask_token");
    localStorage.removeItem("contatask_user");
    localStorage.removeItem("contatask_last_activity");
  }
}

export function getSavedUser(): Usuario | null {
  if (typeof window === "undefined") return null;
  const user = localStorage.getItem("contatask_user");
  return user ? JSON.parse(user) : null;
}

export function setSavedUser(user: Usuario) {
  if (typeof window !== "undefined") {
    localStorage.setItem("contatask_user", JSON.stringify(user));
  }
}

export function checkInactivityTimeout(): boolean {
  if (typeof window === "undefined") return false;
  const lastActivity = localStorage.getItem("contatask_last_activity");
  if (!lastActivity) return false;

  const diffMinutes = (Date.now() - parseInt(lastActivity, 10)) / (1000 * 60);
  if (diffMinutes >= 45) {
    clearSession();
    return true; // Expiró
  }

  // Actualizar marca de actividad
  localStorage.setItem("contatask_last_activity", Date.now().toString());
  return false;
}

async function fetchWithRetry(url: string, options: RequestInit, retries = 0, delay = 300): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch (err: any) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
      // Alternar entre localhost y 127.0.0.1 en caso de desajuste IPv4/IPv6 en Windows
      let nextUrl = url;
      if (url.includes("localhost:5000")) {
        nextUrl = url.replace("localhost:5000", "127.0.0.1:5000");
      } else if (url.includes("127.0.0.1:5000")) {
        nextUrl = url.replace("127.0.0.1:5000", "localhost:5000");
      }
      return fetchWithRetry(nextUrl, options, retries - 1, delay * 1.5);
    }
    throw err;
  }
}

async function request(endpoint: string, options: RequestInit = {}) {
  // Comprobar inactividad
  if (checkInactivityTimeout()) {
    window.location.href = "/login?expired=true";
    throw new Error("Sesión expirada por inactividad de 45 minutos");
  }

  const token = getToken();
  const headers = new Headers(options.headers || {});

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetchWithRetry(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    }, 0);
  } catch (netErr: any) {
    // Si la conexión directa falló y estamos en el navegador, intentar proxy relativo /api
    if (typeof window !== "undefined" && !API_BASE_URL.startsWith("/")) {
      try {
        res = await fetch(`/api${endpoint}`, {
          ...options,
          headers,
        });
      } catch (_) {
        throw new Error("El servidor backend aún no está respondiendo. Por favor verifique que el servicio esté iniciado en el puerto 5000.");
      }
    } else {
      throw new Error("No se pudo conectar con el servidor backend (puerto 5000). Verifique su conexión.");
    }
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !window.location.pathname.includes("/login")) {
      clearSession();
      window.location.href = "/login?unauthorized=true";
    }
    if (res.status === 500 && (typeof data?.error === "string" && data.error.includes("ECONNREFUSED"))) {
      throw new Error("El servidor backend (puerto 5000) no se encuentra disponible. Verifique que el servicio esté iniciado.");
    }
    const err: any = new Error(data.error || `Error en la petición HTTP: ${res.status}`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  login: async (email: string, password: string): Promise<LoginResponse> => {
    const data = await request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (data.token && data.usuario) {
      setToken(data.token);
      setSavedUser(data.usuario);
    }
    return data;
  },

  loginMfa: async (mfaToken: string, code: string): Promise<LoginResponse> => {
    const data = await request("/auth/login-mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mfaToken, code }),
    });
    if (data.token && data.usuario) {
      setToken(data.token);
      setSavedUser(data.usuario);
    }
    return data;
  },

  forgotPassword: (email: string): Promise<{ success: boolean; message: string; smtpConfigured?: boolean; smtpWarning?: string }> =>
    request("/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email })
    }),

  resetPassword: (email: string, code: string, newPassword: string): Promise<{ success: boolean; message: string }> =>
    request("/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code, newPassword })
    }),

  getMfaStatus: (): Promise<MfaStatusResponse> => request("/auth/mfa/status"),

  setupMfa: (): Promise<MfaSetupResponse> =>
    request("/auth/mfa/setup", {
      method: "POST",
    }),

  verifyAndEnableMfa: (secret: string, code: string): Promise<MfaVerifyResponse> =>
    request("/auth/mfa/verify-and-enable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, code }),
    }),

  disableMfa: (password: string): Promise<{ message: string; mfaEnabled: boolean }> =>
    request("/auth/mfa/disable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }),

  regenerateRecoveryCodes: (password: string): Promise<{ message: string; recoveryCodes: string[] }> =>
    request("/auth/mfa/regenerate-recovery-codes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    }),

  getCurrentUser: (): Promise<{ usuario: Usuario }> => request("/auth/me"),
  updateProfile: async (profileData: Partial<Usuario>): Promise<{ message?: string; usuario: Usuario }> => {
    const data = await request("/auth/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profileData),
    });
    if (data.usuario) {
      setSavedUser(data.usuario);
    }
    return data;
  },
  changePassword: (currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> =>
    request("/auth/change-password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  getDemoUsers: () => request("/auth/demo-users"),

  // Clientes
  getClientes: () => request("/clientes"),
  getClientesActivos: () => request("/clientes/activos"),
  getCliente: (idOrRuc: string | number) => request(`/clientes/${idOrRuc}`),
  createCliente: (clienteData: Partial<Cliente>) =>
    request("/clientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clienteData),
    }),
  updateCliente: (id: number, clienteData: Partial<Cliente>): Promise<{ success: boolean; message: string; cliente?: Cliente }> =>
    request(`/clientes/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(clienteData),
    }),
  updateClienteEstado: (id: number, activo: boolean): Promise<{ success: boolean; message: string; cliente?: Cliente }> =>
    request(`/clientes/${id}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activo }),
    }),
  deleteCliente: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/clientes/${id}`, {
      method: "DELETE",
    }),

  // Transacciones
  getTransacciones: (params: Record<string, string | number | boolean> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") query.append(k, String(v));
    });
    return request(`/transacciones?${query.toString()}`);
  },

  getTransaccion: (id: number) => request(`/transacciones/${id}`),

  createTransaccion: (payload: {
    cliente_id: number;
    periodo: string;
    tipo_operacion?: string;
    comprobante_tipo?: string;
    numero_comprobante: string;
    emisor_ruc?: string;
    emisor_razon_social?: string;
    fecha_emision?: string;
    moneda?: string;
    monto_total: number;
    monto_igv?: number;
    requiere_bancarizacion?: boolean;
    observaciones?: string;
  }) =>
    request(`/transacciones`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  evaluarTransaccion: (id: number, accion: "APROBAR" | "RECHAZAR", motivo?: string) =>
    request(`/transacciones/${id}/evaluar`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accion, motivo }),
    }),

  // Documentos
  uploadDocumento: async (transaccionId: number, file: File) => {
    const token = getToken();
    const formData = new FormData();
    formData.append("sustento", file);

    const res = await fetch(`${API_BASE_URL}/documentos/upload/${transaccionId}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Error al subir el sustento");
    }
    return data;
  },

  uploadDocumentosMasivo: async (
    items: Array<{ file: File; transaccionId: number }>,
    onProgress?: (percent: number) => void
  ): Promise<BulkUploadResponse> => {
    const token = getToken();
    const formData = new FormData();

    const asignaciones = items.map((item, index) => ({
      fileIndex: index,
      transaccionId: item.transaccionId,
      originalName: item.file.name,
    }));

    formData.append("asignaciones", JSON.stringify(asignaciones));

    items.forEach((item) => {
      formData.append("archivos", item.file);
    });

    return new Promise<BulkUploadResponse>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/documentos/upload-masivo`);

      if (token) {
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      }

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || `Error ${xhr.status} al procesar carga masiva`));
          }
        } catch {
          reject(new Error(`Error ${xhr.status} procesando la respuesta del servidor`));
        }
      };

      xhr.onerror = () => {
        reject(new Error("Error de red al intentar subir los archivos de forma masiva"));
      };

      xhr.send(formData);
    });
  },

  getDocumentoFileUrl: (id: number, download = false) => {
    return `${API_BASE_URL}/documentos/${id}/file${download ? "?download=true" : ""}`;
  },

  fetchDocumentoBlobUrl: async (id: number): Promise<string> => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/documentos/${id}/file`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      throw new Error("No se pudo cargar el documento adjunto.");
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  downloadDocumento: async (id: number, filename?: string): Promise<void> => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/documentos/${id}/file?download=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      let msg = "No se pudo descargar el documento adjunto.";
      try {
        const err = await res.json();
        msg = err.error || err.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || `documento_${id}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Notificaciones
  enviarNotificacion: (payload: {
    clienteId: number;
    transaccionId?: number;
    canal?: "WHATSAPP" | "EMAIL";
    forzarFalloWhatsApp?: boolean;
    customMensaje?: string;
  }) =>
    request("/notificaciones/enviar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  getNotificacionesAudit: (params: Record<string, string | number> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") query.append(k, String(v));
    });
    return request(`/notificaciones?${query.toString()}`);
  },

  getNotificacionesResumen: () => request("/notificaciones/resumen"),

  // WhatsApp Web JS & Chat
  getWhatsAppStatus: (): Promise<{ whatsapp: WhatsAppStatus }> => request("/whatsapp/status"),
  initializeWhatsApp: (): Promise<{ message: string; result: { status: string; qrCode: string } }> =>
    request("/whatsapp/initialize", { method: "POST" }),
  confirmScanWhatsApp: (data?: { phoneNumber?: string; pushname?: string }): Promise<{ message: string; whatsapp: WhatsAppStatus }> =>
    request("/whatsapp/confirm-scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data || {}),
    }),
  disconnectWhatsApp: (): Promise<{ status: string; message: string }> =>
    request("/whatsapp/disconnect", { method: "POST" }),
  sendWhatsAppTestMessage: (to: string, message: string): Promise<{ message: string; result: any }> =>
    request("/whatsapp/send-test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to, message }),
    }),
  configureWhatsAppAccount: (data: { phoneNumber: string; pushname?: string }): Promise<{ message: string; whatsapp: WhatsAppStatus }> =>
    request("/whatsapp/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  requestWhatsAppPairingCode: (data: { phoneNumber: string; pushname?: string }): Promise<{ message: string; pairingCode: string; phoneNumber: string; expiresInSeconds: number; whatsapp: WhatsAppStatus }> =>
    request("/whatsapp/pairing-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  getWhatsAppStreamUrl: () => `${API_BASE_URL}/whatsapp/stream`,

  // WhatsApp Chat en Tiempo Real
  getWhatsAppConversaciones: (): Promise<{ success: boolean; conversaciones: WhatsAppConversacion[] }> =>
    request("/whatsapp/chat/conversaciones"),
  getWhatsAppMensajes: (phoneNumber: string): Promise<{ success: boolean; mensajes: WhatsAppChatMensaje[] }> =>
    request(`/whatsapp/chat/${encodeURIComponent(phoneNumber)}/mensajes`),
  sendWhatsAppChatMessage: (data: { to: string; message: string; mediaUrl?: string; mediaType?: string; mediaName?: string; clienteId?: number; clienteRuc?: string }): Promise<{ success: boolean; message: string; data: any }> =>
    request("/whatsapp/chat/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  marcarWhatsAppChatLeido: (phoneNumber: string): Promise<{ success: boolean }> =>
    request(`/whatsapp/chat/${encodeURIComponent(phoneNumber)}/read`, {
      method: "PATCH",
    }),
  deleteWhatsAppChat: (phoneNumber: string): Promise<{ success: boolean; message: string; deletedCount: number }> =>
    request(`/whatsapp/chat/${encodeURIComponent(phoneNumber)}`, {
      method: "DELETE",
    }),
  downloadWhatsAppMedia: async (mensajeId: number, filename: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/whatsapp/chat/media/${mensajeId}?download=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      let msg = "No se pudo descargar el archivo adjunto.";
      try {
        const errData = await res.json();
        msg = errData.error || errData.message || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "adjunto";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  vincularWhatsAppMedia: (mensajeId: number, transaccionId: number): Promise<{ success: boolean; message: string; documentoId: number; transaccionId: number }> =>
    request(`/whatsapp/chat/media/${mensajeId}/vincular`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transaccionId }),
    }),
  crearDocumentoDesdeWhatsAppMedia: (
    mensajeId: number,
    payload: {
      cliente_id: number;
      periodo: string;
      tipo_operacion?: string;
      comprobante_tipo?: string;
      numero_comprobante: string;
      emisor_ruc?: string;
      emisor_razon_social?: string;
      fecha_emision?: string;
      moneda?: string;
      monto_total: number;
      observaciones?: string;
    }
  ): Promise<{ success: boolean; message: string; transaccion: any; documentoId: number }> =>
    request(`/whatsapp/chat/media/${mensajeId}/crear-documento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  simularWhatsAppEntrante: (data: { from: string; senderName?: string; text: string; mediaUrl?: string; mediaType?: string; mediaName?: string }): Promise<{ success: boolean; message: string; data: any }> =>
    request("/whatsapp/chat/simulate-incoming", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  // Endpoints para Centro de Correos (Nodemailer / SMTP)
  sendEmail: (data: {
    to?: string;
    subject?: string;
    html?: string;
    text?: string;
    clienteId?: number;
    transaccionId?: number;
    templateId?: string;
    templateData?: Record<string, any>;
  }): Promise<{ success: boolean; message: string; result: any }> =>
    request("/email/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  getEmailTemplates: (): Promise<{ success: boolean; templates: EmailTemplate[] }> =>
    request("/email/templates"),

  previewEmailTemplate: (data: {
    templateId: string;
    data?: Record<string, any>;
    clienteId?: number;
  }): Promise<{ success: boolean; subject: string; html: string; text: string }> =>
    request("/email/templates/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  getSmtpConfig: (): Promise<{ success: boolean; config: SmtpConfig }> =>
    request("/email/config"),

  updateSmtpConfig: (data: {
    host?: string;
    port?: number;
    user?: string;
    pass?: string;
    from?: string;
    secure?: boolean;
  }): Promise<{ success: boolean; message: string; config: SmtpConfig }> =>
    request("/email/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  testSmtpConnection: (data: {
    testEmail?: string;
    host?: string;
    port?: number;
    user?: string;
    pass?: string;
    secure?: boolean;
  }): Promise<{ success: boolean; result: any }> =>
    request("/email/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  getEmailHistory: (clienteId?: number, limit = 50): Promise<{ success: boolean; history: Notificacion[] }> =>
    request(`/email/history?${clienteId ? `clienteId=${clienteId}&` : ""}limit=${limit}`),

  // Endpoints para Recepción de Correos (IMAP / Bandeja de Entrada)
  getCorreosRecibidos: (params: {
    clienteId?: number;
    ruc?: string;
    soloNoLeidos?: boolean;
    conAdjuntos?: boolean;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<{
    success: boolean;
    correos: CorreoRecibido[];
    stats: CorreoStats;
    imapConfig: ImapConfig;
  }> => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") query.append(k, String(v));
    });
    return request(`/email/recibidos?${query.toString()}`);
  },

  getCorreoRecibido: (id: number): Promise<{ success: boolean; correo: CorreoRecibido }> =>
    request(`/email/recibidos/${id}`),

  sincronizarBandeja: (data: {
    maxDescargas?: number;
    soloNoLeidos?: boolean;
  } = {}): Promise<{
    success: boolean;
    procesados: number;
    nuevos: number;
    ultimaSincronizacion: string;
    message: string;
  }> =>
    request("/email/sincronizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  testImapConnection: (): Promise<{ success: boolean; message: string; totalMensajes?: number; mensajesNoLeidos?: number }> =>
    request("/email/test-imap", {
      method: "POST",
    }),

  marcarCorreoLeido: (id: number, leido = true): Promise<{ success: boolean; message: string }> =>
    request(`/email/recibidos/${id}/leido`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ leido }),
    }),

  convertirAdjuntoEnSustento: (
    correoId: number,
    data: {
      transaccionId: number;
      nombreArchivo: string;
      nombreOriginal: string;
      rutaArchivo?: string;
      mimeType: string;
      tamanoBytes: number;
    }
  ): Promise<{
    success: boolean;
    message: string;
    documentoId: number;
    transaccionId: number;
  }> =>
    request(`/email/recibidos/${correoId}/convertir-sustento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  eliminarCorreoRecibido: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/email/recibidos/${id}`, {
      method: "DELETE",
    }),

  simularCorreoRecibido: (data: {
    remitente?: string;
    email?: string;
    asunto?: string;
    cuerpo?: string;
    ruc?: string;
    adjuntos?: AdjuntoCorreo[];
  }): Promise<{ success: boolean; message: string; correo: CorreoRecibido }> =>
    request("/email/simular", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  // Endpoints para SUNAT Operaciones en Línea (SOL), Token y Buzón
  getSunatCredenciales: (clienteId: number): Promise<SunatCredenciales> =>
    request(`/sunat/credenciales/${clienteId}`),

  guardarSunatCredenciales: (
    clienteId: number,
    data: {
      usuario_sol: string;
      clave_sol?: string;
      sunat_client_id?: string;
      sunat_client_secret?: string;
    }
  ): Promise<{ success: boolean; message: string; cliente: Partial<Cliente> }> =>
    request(`/sunat/credenciales/${clienteId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  validarSunatConexion: (
    clienteId: number,
    data: {
      ruc?: string;
      usuario_sol?: string;
      clave_sol?: string;
      sunat_client_id?: string;
      sunat_client_secret?: string;
    } = {}
  ): Promise<SunatValidacionResult> =>
    request(`/sunat/validar-conexion/${clienteId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  generarTokenSunatDirecto: (data: {
    ruc: string;
    usuario_sol: string;
    clave_sol: string;
    sunat_client_id?: string;
    sunat_client_secret?: string;
  }): Promise<SunatValidacionResult> =>
    request("/sunat/generar-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  getSunatAutologin: (clienteId: number): Promise<SunatAutologinPayload> =>
    request(`/sunat/autologin/${clienteId}`),

  getSunatAutologinLaunchUrl: (clienteId: number): string =>
    `${API_BASE_URL}/sunat/autologin/${clienteId}/launch`,

  getBuzonSolMensajes: (params: {
    clienteId?: number;
    ruc?: string;
    estado?: string;
    categoria?: string;
    limit?: number;
    offset?: number;
  } = {}): Promise<{
    success: boolean;
    mensajes: BuzonSolMensaje[];
    stats: BuzonSolStats;
    total: number;
  }> => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") query.append(k, String(v));
    });
    return request(`/sunat/buzon?${query.toString()}`);
  },

  sincronizarBuzonSol: (clienteId: number): Promise<{
    success: boolean;
    message: string;
    notificaciones_nuevas?: number;
    mensajes_nuevos?: number;
    total_notificaciones_sunat?: number;
    total_mensajes_sunat?: number;
    mensajes: BuzonSolMensaje[];
    stats: BuzonSolStats;
    ultima_sincronizacion: string;
  }> =>
    request(`/sunat/buzon/sincronizar/${clienteId}`, {
      method: "POST",
    }),

  sincronizarBuzonSolTodos: (): Promise<{
    success: boolean;
    message: string;
    total_procesados: number;
    total_nuevas_notificaciones?: number;
    total_nuevos_mensajes?: number;
    total_nuevos?: number;
    total_omitidos: number;
    total_errores?: number;
    detalles: Array<{
      clienteId: number;
      ruc: string;
      razon_social: string;
      estado: string;
      notificaciones?: number;
      mensajes?: number;
      nuevos?: number;
      mensaje_error?: string;
    }>;
    mensajes: BuzonSolMensaje[];
    stats: BuzonSolStats;
    ultima_sincronizacion: string;
  }> =>
    request("/sunat/buzon/sincronizar-todos", {
      method: "POST",
    }),

  marcarBuzonSolLeido: (mensajeId: number): Promise<{
    success: boolean;
    message: string;
    mensaje: BuzonSolMensaje;
  }> =>
    request(`/sunat/buzon/${mensajeId}/leido`, {
      method: "PATCH",
    }),

  getBuzonSolDetalle: (mensajeId: number): Promise<BuzonSolMensaje> =>
    request(`/sunat/buzon/${mensajeId}/detalle`),

  getBuzonSolAdjuntoUrl: (mensajeId: number, codArchivo: number | string): string =>
    `${API_BASE_URL}/sunat/buzon/adjunto/${mensajeId}/${codArchivo}`,

  descargarBuzonSolAdjunto: async (mensajeId: number, codArchivo: number | string, nombreArchivo?: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/sunat/buzon/adjunto/${mensajeId}/${codArchivo}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    });
    if (!res.ok) {
      throw new Error(`Error descargando archivo oficial de SUNAT (${res.status})`);
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo || `Constancia_SUNAT_${codArchivo}.pdf`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  // Cronograma SUNAT
  getCronogramaOficial: (periodo?: string): Promise<CronogramaOficial> =>
    request(`/sunat/cronograma${periodo ? `?periodo=${periodo}` : ""}`),

  sincronizarCronogramaSunatPortal: (periodo?: string): Promise<{
    success: boolean;
    periodo: string;
    resolucion: string;
    fuente_oficial: string;
    url_oficial: string;
    portal_sunat_activo: boolean;
    sincronizado_at: string;
    cronograma_digitos: CronogramaDigito[];
  }> =>
    request("/sunat/cronograma/sincronizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo }),
    }),

  getCronogramaClientes: (periodo?: string): Promise<CronogramaClientesResult> =>
    request(`/sunat/cronograma/clientes${periodo ? `?periodo=${periodo}` : ""}`),

  getVencimientoRuc: (
    ruc: string,
    periodo?: string,
    buenContribuyente?: boolean
  ): Promise<{
    ruc: string;
    periodo: string;
    vencimiento: string;
    vencimientoFormateado: string;
  }> => {
    const query = new URLSearchParams();
    if (periodo) query.append("periodo", periodo);
    if (buenContribuyente) query.append("buenContribuyente", "true");
    const qStr = query.toString();
    return request(`/sunat/cronograma/ruc/${ruc}${qStr ? `?${qStr}` : ""}`);
  },

  getSirePropuesta: (clienteId: number | string, periodo: string, tipo: "RCE" | "RVIE" = "RCE"): Promise<{ success: boolean; propuesta: SirePropuesta; comprobantes: SireComprobante[]; metricas: SireMetricas }> =>
    request(`/sire/${clienteId}/propuesta?periodo=${periodo}&tipo=${tipo}`),

  extraerSirePropuesta: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    opciones?: {
      ambiente?: "prod" | "beta";
      forzarApi?: boolean;
      codTipoArchivo?: "0" | "1";
      codOrigenEnvio?: "1" | "2";
    }
  ): Promise<{
    success: boolean;
    message: string;
    propuesta: SirePropuesta;
    numTicket?: string | null;
    estadoTicket?: {
      codEstado?: string | null;
      desEstado?: string | null;
      archivosReporte?: Array<{ nomArchivoReporte: string; codTipoArchivoReporte?: string | null }>;
    } | null;
    archivo?: {
      filename: string;
      contentType: string;
      sizeBytes: number;
      isZip: boolean;
      base64: string;
      archivosInternos?: string[];
    } | null;
    urlConsultada?: string;
    statusHttp?: number;
    totalRegistrosApi?: number;
    rawResponse?: any;
  }> =>
    request(`/sire/${clienteId}/extraer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, tipo, ...opciones })
    }),

  testSireApiConexion: (clienteId: number | string, ambiente: "prod" | "beta" = "prod"): Promise<{
    success: boolean;
    conectado: boolean;
    modo: "API_SUNAT_OFICIAL" | "SIN_CREDENCIALES_API" | "SIN_CREDENCIALES_SOL" | "ERROR_CONEXION_SUNAT" | string;
    mensaje: string;
    tokenValidoHasta?: string;
    expiresInSegundos?: number;
    ambiente?: string;
    ruc?: string;
    razonSocial?: string;
    faltantes?: string[];
    error?: string;
  }> =>
    request(`/sire/${clienteId}/test-api`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ambiente })
    }),

  excluirSireComprobante: (
    comprobanteId: number,
    motivo?: string,
    options?: { excluirEnSunat?: boolean; fase?: "propuesta" | "preliminar"; ambiente?: "prod" | "beta" }
  ): Promise<{ success: boolean; message?: string; warning?: string | null; comprobante: SireComprobante; sunat?: any }> =>
    request(`/sire/comprobantes/${comprobanteId}/excluir`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        motivo,
        excluirEnSunat: options?.excluirEnSunat ?? true,
        fase: options?.fase,
        ambiente: options?.ambiente ?? "prod"
      })
    }),

  incluirSireComprobante: (
    comprobanteId: number,
    options?: { incluirEnSunat?: boolean; ambiente?: "prod" | "beta" }
  ): Promise<{ success: boolean; message?: string; warning?: string | null; comprobante: SireComprobante; sunat?: any }> =>
    request(`/sire/comprobantes/${comprobanteId}/incluir`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        incluirEnSunat: options?.incluirEnSunat ?? true,
        ambiente: options?.ambiente ?? "prod"
      })
    }),

  agregarSireComprobanteManual: (
    clienteId: number | string,
    periodo: string,
    data: any
  ): Promise<{ success: boolean; message?: string; warning?: string | null; comprobante: SireComprobante; sunat?: any }> =>
    request(`/sire/${clienteId}/comprobantes/manual?periodo=${periodo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }),

  importarSireTxt: (
    clienteId: number | string,
    payload: {
      periodo: string;
      tipo: "RCE" | "RVIE";
      txtContent: string;
      registrarEnSunat?: boolean;
      fase?: "propuesta" | "preliminar";
      ambiente?: "prod" | "beta";
    }
  ): Promise<{ success: boolean; message: string; warning?: string | null; totalImportados: number; sunat?: any }> =>
    request(`/sire/${clienteId}/comprobantes/importar-txt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),

  eliminarSireComprobante: (
    comprobanteId: number,
    opciones?: { eliminarEnSunat?: boolean; fase?: "propuesta" | "preliminar"; ambiente?: "prod" | "beta" }
  ): Promise<{ success: boolean; message: string; warning?: string | null; deletedId: number; sunat?: any }> => {
    const params = new URLSearchParams();
    if (opciones?.eliminarEnSunat) params.set("eliminarEnSunat", "true");
    if (opciones?.fase) params.set("fase", opciones.fase);
    if (opciones?.ambiente) params.set("ambiente", opciones.ambiente);
    const qs = params.toString() ? `?${params.toString()}` : "";
    return request(`/sire/comprobantes/${comprobanteId}${qs}`, {
      method: "DELETE"
    });
  },

  consolidarSirePropuesta: (clienteId: number | string, periodo: string, tipo: "RCE" | "RVIE" = "RCE"): Promise<{ success: boolean; propuesta: SirePropuesta }> =>
    request(`/sire/${clienteId}/consolidar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, tipo })
    }),

  getLiquidacionTributaria: (clienteId: number | string, periodo: string): Promise<{ success: boolean; liquidacion: DeclaracionMensual }> =>
    request(`/sire/${clienteId}/liquidacion?periodo=${periodo}`),

  compararLiquidacionSunat: (
    clienteId: number | string,
    periodo: string,
    payload: { calculoSunatIgv?: number | string; calculoSunatRenta?: number | string; coeficienteRenta?: number | string }
  ): Promise<{ success: boolean; message: string; liquidacion: DeclaracionMensual }> =>
    request(`/sire/${clienteId}/liquidacion/comparar`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, ...payload })
    }),

  declararYGenerarNps: (
    clienteId: number | string,
    periodo: string,
    opciones?: { nps?: string; numeroOrdenDj?: string; enviarNotificacion?: boolean }
  ): Promise<{ success: boolean; declaracion: DeclaracionMensual }> =>
    request(`/sire/${clienteId}/declarar-nps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, ...opciones })
    }),

  notificarClienteLiquidacion: (
    clienteId: number | string,
    periodo: string
  ): Promise<{ success: boolean; message: string; declaracion: DeclaracionMensual; resultados?: any }> =>
    request(`/sire/${clienteId}/notificar-pago`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo })
    }),

  descargarConstanciaPresentacion: async (clienteId: number | string, periodo: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/sire/${clienteId}/constancia-presentacion?periodo=${encodeURIComponent(periodo)}`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Error al descargar la constancia de presentación");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `CONSTANCIA_FV0621_${periodo.replace(/\D/g, "")}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  descargarPlanoSireAutenticado: async (clienteId: number | string, periodo: string, tipo: "RCE" | "RVIE" = "RCE") => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/sire/${clienteId}/archivo-plano?periodo=${encodeURIComponent(periodo)}&tipo=${tipo}`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Error al descargar el archivo plano TXT SUNAT");
    }
    const cd = res.headers.get("content-disposition") || "";
    const match = cd.match(/filename="?([^"]+)"?/i);
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = match?.[1] || `LE_${tipo}_${periodo.replace(/\D/g, "")}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },

  getDeclaracionesCliente: (ruc: string): Promise<{ success: boolean; declaraciones: DeclaracionMensual[] }> =>
    request(`/sire/cliente/${encodeURIComponent(ruc)}/declaraciones`),

  subirComprobantePagoDeclaracion: async (
    declaracionId: number | string,
    file: File,
    datos?: { numeroOperacion?: string; montoPagado?: string | number; banco?: string }
  ): Promise<{ success: boolean; message: string; declaracion: DeclaracionMensual }> => {
    const token = getToken();
    const formData = new FormData();
    formData.append("comprobante", file);
    if (datos?.numeroOperacion) formData.append("numeroOperacion", datos.numeroOperacion);
    if (datos?.montoPagado !== undefined) formData.append("montoPagado", String(datos.montoPagado));
    if (datos?.banco) formData.append("banco", datos.banco);

    const res = await fetch(`${API_BASE_URL}/sire/declaraciones/${declaracionId}/comprobante-pago`, {
      method: "POST",
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: formData
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Error al enviar comprobante de pago");
    }
    return data;
  },

  registrarPagoDeclaracion: (
    declaracionId: number | string,
    opciones?: { aprobado?: boolean; observacion?: string }
  ): Promise<{ success: boolean; message: string; declaracion: DeclaracionMensual }> =>
    request(`/sire/declaraciones/${declaracionId}/registrar-pago`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(opciones || { aprobado: true })
    }),

  descargarComprobantePagoDeclaracion: async (declaracionId: number | string, nombreSugerido?: string) => {
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/sire/declaraciones/${declaracionId}/comprobante-pago/file`, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Error al abrir comprobante de pago");
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) {
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreSugerido || `comprobante_pago_${declaracionId}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  },

  getDescargaPlanoSireUrl: (clienteId: number | string, periodo: string, tipo: "RCE" | "RVIE" = "RCE"): string =>
    `${API_BASE_URL}/sire/${clienteId}/archivo-plano?periodo=${periodo}&tipo=${tipo}`,

  sireAceptarPropuesta: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    ambiente: "prod" | "beta" = "prod"
  ): Promise<{
    success: boolean;
    numTicket: string;
    fecRecepcion: string;
    codEstado: string;
    desEstado: string;
    mensaje: string;
    simulado?: boolean;
    raw?: any;
  }> =>
    request(`/sire/${clienteId}/api-directa/aceptar-propuesta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, tipo, ambiente })
    }),

  sireReemplazarPropuesta: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    opciones?: { ambiente?: "prod" | "beta"; archivoNombre?: string; contenidoBase64?: string }
  ): Promise<{
    success: boolean;
    numTicket: string;
    fecRecepcion: string;
    codEstado: string;
    desEstado: string;
    mensaje: string;
    simulado?: boolean;
    raw?: any;
  }> =>
    request(`/sire/${clienteId}/api-directa/reemplazar-propuesta`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, tipo, ...opciones })
    }),

  sireRegistrarPreliminar: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    ambiente: "prod" | "beta" = "prod"
  ): Promise<{
    success: boolean;
    numTicket: string;
    numConstancia?: string;
    fecGeneracion?: string;
    codEstado: string;
    desEstado: string;
    mensaje: string;
    simulado?: boolean;
    raw?: any;
  }> =>
    request(`/sire/${clienteId}/api-directa/registrar-preliminar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo, tipo, ambiente })
    }),

  sireConsultarTicket: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    ticket: string,
    ambiente: "prod" | "beta" = "prod"
  ): Promise<{
    success: boolean;
    numTicket: string;
    codEstado: string;
    desEstado: string;
    fecRespuesta: string;
    mensaje?: string;
    simulado?: boolean;
    raw?: any;
  }> =>
    request(`/sire/${clienteId}/api-directa/consultar-ticket?periodo=${periodo}&tipo=${tipo}&ticket=${encodeURIComponent(ticket)}&ambiente=${ambiente}`),

  sireConsultarPropuestaDirecta: (
    clienteId: number | string,
    periodo: string,
    tipo: "RCE" | "RVIE" = "RCE",
    ambiente: "prod" | "beta" = "prod",
    pagina = 1
  ): Promise<{
    success: boolean;
    periodo: string;
    tipoRegistro: string;
    totalRegistros: number;
    comprobantes: any[];
    modo?: string;
    aviso?: string;
  }> =>
    request(`/sire/${clienteId}/api-directa/consultar-propuesta?periodo=${periodo}&tipo=${tipo}&ambiente=${ambiente}&pagina=${pagina}`),

  getPlamePeriodo: (clienteId: number | string, periodo: string): Promise<{ success: boolean; periodo: PlamePeriodo; trabajadores: PlameTrabajador[]; metricas: any }> =>
    request(`/plame/${clienteId}/periodo?periodo=${periodo}`),

  guardarPlameTrabajador: (clienteId: number | string, periodo: string, data: Partial<PlameTrabajador>): Promise<{ success: boolean; periodo: PlamePeriodo; trabajadores: PlameTrabajador[] }> =>
    request(`/plame/${clienteId}/trabajadores?periodo=${periodo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }),

  eliminarPlameTrabajador: (trabajadorId: number): Promise<{ success: boolean }> =>
    request(`/plame/trabajadores/${trabajadorId}`, {
      method: "DELETE"
    }),

  validarPlame: (clienteId: number | string, periodo: string): Promise<{ success: boolean; esValido: boolean; errores?: any[]; totalErrores?: number; mensaje?: string }> =>
    request(`/plame/${clienteId}/validar?periodo=${periodo}`),

  generarArchivosPlame: (clienteId: number | string, periodo: string): Promise<{ success: boolean; archivos: Array<{ nombre: string; contenido: string; descripcion: string }> }> =>
    request(`/plame/${clienteId}/generar-archivos?periodo=${periodo}`, {
      method: "POST"
    }),

  declararPlame: (clienteId: number | string, periodo: string): Promise<{ success: boolean; mensaje: string; nps: string }> =>
    request(`/plame/${clienteId}/declarar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodo })
    }),

  // ==========================================
  // DATOS MAESTROS Y MANTENIMIENTO
  // ==========================================
  getAniosFiscales: (): Promise<{ success: boolean; anios: AnioFiscal[] }> =>
    request("/mantenimiento/anios"),

  createAnioFiscal: (data: Partial<AnioFiscal> & { autogenerarPeriodos?: boolean }): Promise<{ success: boolean; message: string; anio: AnioFiscal }> =>
    request("/mantenimiento/anios", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updateAnioFiscal: (id: number, data: Partial<AnioFiscal>): Promise<{ success: boolean; message: string; anio: AnioFiscal }> =>
    request(`/mantenimiento/anios/${id}`, {
      method: "PUT",
      body: JSON.stringify(data)
    }),

  deleteAnioFiscal: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/mantenimiento/anios/${id}`, {
      method: "DELETE"
    }),

  generarPeriodosAnio: (anio: number): Promise<{ success: boolean; message: string; result: any }> =>
    request(`/mantenimiento/anios/${anio}/generar-periodos`, {
      method: "POST"
    }),

  getPeriodosFiscales: (query?: { anio?: number | string; estado?: string; soloActivos?: boolean }): Promise<{ success: boolean; periodos: PeriodoFiscal[] }> => {
    const params = new URLSearchParams();
    if (query?.anio) params.append("anio", String(query.anio));
    if (query?.estado) params.append("estado", query.estado);
    if (query?.soloActivos) params.append("soloActivos", "true");
    const qs = params.toString();
    return request(`/mantenimiento/periodos${qs ? `?${qs}` : ""}`);
  },

  getPeriodoActual: (): Promise<{ success: boolean; periodo: PeriodoFiscal }> =>
    request("/mantenimiento/periodo-actual"),

  createPeriodoFiscal: (data: Partial<PeriodoFiscal>): Promise<{ success: boolean; message: string; periodo: PeriodoFiscal }> =>
    request("/mantenimiento/periodos", {
      method: "POST",
      body: JSON.stringify(data)
    }),

  updatePeriodoFiscal: (id: number, data: Partial<PeriodoFiscal>): Promise<{ success: boolean; message: string; periodo: PeriodoFiscal }> =>
    request(`/mantenimiento/periodos/${id}`, {
      method: "PUT",
      body: JSON.stringify(data)
    }),

  setPeriodoActual: (id: number): Promise<{ success: boolean; message: string; periodo: PeriodoFiscal }> =>
    request(`/mantenimiento/periodos/${id}/actual`, {
      method: "PUT"
    }),

  deletePeriodoFiscal: (id: number): Promise<{ success: boolean; message: string }> =>
    request(`/mantenimiento/periodos/${id}`, {
      method: "DELETE"
    }),
};

export interface EmailTemplate {
  id: string;
  name: string;
  description: string;
  defaultSubject: string;
  variables: string[];
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  rawUser: string;
  from: string;
  isConfigured: boolean;
  mode: "SIMULADO_LOCAL" | "SMTP_ACTIVO";
}

export interface WhatsAppStatus {
  status: "DISCONNECTED" | "INITIALIZING" | "QR_READY" | "CONNECTED" | "ERROR";
  isConnected: boolean;
  qrCode: string | null;
  qrCreatedAt?: number;
  qrExpiresInSeconds?: number;
  qrRemainingSeconds?: number;
  pairingCode?: string | null;
  pairingCodeRemainingSeconds?: number;
  pairingCodeExpiresInSeconds?: number;
  pairingCodePhoneNumber?: string | null;
  configuredPhoneNumber?: string;
  configuredPushname?: string;
  connectedUser: {
    phoneNumber: string;
    formattedNumber: string;
    pushname: string;
    platform: string;
    batteryLevel?: number;
    connectedAt: string;
  } | null;
  sessionStartTime: string | null;
  messagesSentCount: number;
  lastMessage: {
    id: string;
    to: string;
    message: string;
    sentAt: string;
    status: string;
  } | null;
}

export interface WhatsAppChatMensaje {
  id: number;
  message_id: string;
  phone_number: string;
  contact_name: string | null;
  cliente_id: number | null;
  cliente_ruc: string | null;
  from_me: number; // 1 = sent, 0 = received
  message_text: string;
  media_url?: string | null;
  media_type?: string | null;
  media_name?: string | null;
  status: string;
  is_read: number;
  timestamp: string;
}

export interface WhatsAppConversacion {
  phone_number: string;
  contact_name: string | null;
  cliente_id: number | null;
  cliente_ruc: string | null;
  cliente_razon_social: string | null;
  last_message: string;
  last_timestamp: string;
  unread_count: number;
  last_from_me: number;
}

export interface AdjuntoCorreo {
  nombre_archivo: string;
  nombre_original: string;
  mime_type: string;
  tamano_bytes: number;
  ruta_archivo?: string;
  url: string;
}

export interface CorreoRecibido {
  id: number;
  message_id?: string;
  uid?: string;
  remitente: string;
  remitente_email: string;
  destinatario?: string;
  asunto: string;
  fecha: string | number;
  cuerpo_texto: string;
  cuerpo_html?: string | null;
  leido: boolean | number;
  cliente_id?: number | null;
  cliente_ruc?: string | null;
  cliente_razon_social?: string | null;
  cliente_ruc_relacionado?: string | null;
  transaccion_id?: number | null;
  transaccion_comprobante?: string | null;
  tiene_adjuntos: boolean | number;
  adjuntos?: AdjuntoCorreo[];
  procesado_como_sustento: boolean | number;
  created_at?: string;
}

export interface CorreoStats {
  total: number;
  noLeidos: number;
  conAdjuntos: number;
  procesados: number;
}

export interface ImapConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  hasPassword: boolean;
  isConfigured: boolean;
  ultimaSincronizacion: string | null;
  sincronizando: boolean;
  ultimoError: string | null;
}

export interface SunatCredenciales {
  clienteId: number;
  ruc: string;
  razon_social: string;
  usuario_sol: string;
  tiene_clave_sol: boolean;
  sunat_client_id?: string;
  tiene_sunat_client_secret?: boolean;
  sunat_estado_conexion: "NO_CONFIGURADO" | "PENDIENTE_VALIDACION" | "CONECTADO" | "ERROR";
  sunat_token_expires_at?: string;
  sunat_ultimo_acceso?: string;
  sunat_ultimo_error?: string;
  tiene_token: boolean;
}

export interface SunatValidacionResult {
  success: boolean;
  valido: boolean;
  access_token: string;
  token_type: string;
  expires_in: number;
  expires_at: string;
  modo: string;
  mensaje: string;
  contribuyente: {
    ruc: string;
    razon_social: string;
    usuario_sol: string;
    estado: string;
    condicion: string;
    regimen_tributario: string;
    domicilio_fiscal: string;
  };
}

export interface SunatAutologinPayload {
  cliente: {
    id: number;
    ruc: string;
    razon_social: string;
    usuario_sol: string;
    clave_sol: string;
    tiene_token: boolean;
    token_expires_at?: string;
  };
  sunatPortalUrl: string;
  sunatLoginUrl: string;
  autoSubmitHtml: string;
}

export interface BuzonSolMensaje {
  id: number;
  cliente_id: number;
  cliente_ruc: string;
  cliente_razon_social?: string;
  cliente_email?: string;
  cliente_celular?: string;
  numero_notificacion: string;
  categoria_buzon?: "NOTIFICACION" | "MENSAJE" | string;
  tipo_documento: "CARTA_INDUCTIVA" | "ESQUELA_CITACION" | "ORDEN_PAGO" | "RESOLUCION_COACTIVA" | "AVISO_VENCIMIENTO" | "REPORTE_SIRE" | "REPORTE_COMPROBANTES" | "COMUNICACION_INFORMATIVA" | "NOTIFICACION_OFICIAL" | string;
  asunto: string;
  mensaje: string;
  fecha_deposito: string;
  fecha_lectura?: string;
  estado: "NO_LEIDO" | "LEIDO" | "URGENTE" | "ATENDIDO";
  plazo_dias?: number;
  fecha_vencimiento_plazo?: string;
  adjunto_nombre?: string;
  requiere_respuesta: boolean | number;
  detalle_json?: string;
  detalle?: {
    origen: string;
    datos_documento?: Record<string, any> | null;
    adjuntos?: Array<{
      codArchivo: number | null;
      nombre: string;
      tamano?: string;
      tipo: string;
    }>;
    nombUsuario?: string;
    fecLectura?: string;
    emisor?: string;
    dependencia?: string;
    fechaConsulta?: string;
    resumen?: string;
    texto_html?: string;
    cuerpo_legible?: string;
  };
  created_at: string;
}

export interface BuzonSolStats {
  total: number;
  no_leidos: number;
  urgentes: number;
  leidos: number;
  requieren_respuesta: number;
  total_notificaciones?: number;
  total_mensajes?: number;
}

export interface CronogramaDigito {
  digito_grupo: string;
  digito_label: string;
  fecha_vencimiento: string;
}

export interface CronogramaOficial {
  periodo: string;
  year: number;
  month: number;
  resolucion_sunat: string;
  url_oficial?: string;
  sincronizado_at?: string;
  mes_nombre: string;
  mes_vencimiento_nombre: string;
  year_vencimiento: number;
  cronograma_digitos: CronogramaDigito[];
}

export interface CronogramaClienteItem {
  id: number;
  clienteDbId: number;
  nombre: string;
  nombreComercial?: string;
  ruc: string;
  ultimoDigito: string;
  vencimiento: string;
  vencimientoFormateado: string;
  diasRestantes: number;
  pendientes: number;
  estadoColor: "green" | "orange" | "red" | string;
  estadoTexto: string;
  email: string;
  celular: string;
  regimen_tributario?: string;
}

export interface CronogramaClientesResult {
  success: boolean;
  periodo: string;
  cronoOficial: CronogramaOficial;
  items: CronogramaClienteItem[];
  totalEmpresas: number;
  empresasAlDia: number;
  empresasPendientes: number;
  empresasUrgentes: number;
  sincronizado_at: string;
}

// Interfaces de SIRE (Sistema Integrado de Registros Electrónicos)
export interface SirePropuesta {
  id: number;
  cliente_id: number;
  cliente_ruc: string;
  periodo: string;
  tipo_registro: "RVIE" | "RCE";
  estado: "PROPUESTA_SUNAT" | "PRELIMINAR" | "FINAL_ACEPTADA" | "REEMPLAZADA";
  total_comprobantes: number;
  base_imponible: number;
  igv: number;
  total: number;
  ticket_sunat?: string;
  origen_datos?: "API_SUNAT_OFICIAL" | "CRUCE_INTERNO" | string;
  api_diagnostico?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SireComprobante {
  id: number;
  sire_propuesta_id?: number;
  cliente_id: number;
  periodo: string;
  tipo_registro: "RVIE" | "RCE";
  tipo_comprobante: string;
  serie: string;
  numero: string;
  emisor_ruc: string;
  emisor_razon_social: string;
  fecha_emision: string;
  fecha_vcto?: string;
  moneda: string;
  tipo_cambio: number;
  base_imponible: number;
  igv: number;
  monto_total: number;
  estado_cruce: "COINCIDE" | "SOLO_EN_SUNAT" | "SOLO_EN_SISTEMA" | "DISCREPANCIA_MONTO" | "EXCLUIDO";
  transaccion_id?: number | null;
  motivo_exclusion?: string | null;
  es_manual: boolean;
  cod_car?: string | null;
  tipo_doc_identidad?: string | null;
  datos_adicionales?: Record<string, any> | null;
  ticket_envio_sunat?: string | null;
  created_at?: string;
}

export interface SireMetricas {
  total: number;
  coincidentes: number;
  soloSunat: number;
  soloSistema: number;
  discrepancias?: number;
  excluidos: number;
  baseAceptada: number;
  igvAceptado: number;
  porcentajeCoincidencia: number;
}

export interface DeclaracionMensual {
  id: number;
  cliente_id: number;
  cliente_ruc: string;
  periodo: string;
  regimen_tributario: string;
  ventas_base: number;
  ventas_igv: number;
  compras_base: number;
  compras_igv: number;
  igv_determinado: number;
  coeficiente_renta: number;
  renta_determinada: number;
  total_tributo_pagar: number;
  calculo_sunat_igv?: number;
  calculo_sunat_renta?: number;
  estado_coincidencia: "COINCIDE" | "DISCREPANCIA" | "PENDIENTE_CALCULO";
  estado_declaracion: "CALCULADO" | "DECLARADO" | "CON_NPS" | "COMPROBANTE_ENVIADO" | "PAGADO";
  numero_orden_dj?: string;
  nps?: string;
  fecha_limite_pago?: string;
  constancia_url?: string;
  constancia_nombre?: string;
  comprobante_pago_archivo?: string;
  comprobante_pago_nombre?: string;
  comprobante_pago_url?: string;
  comprobante_pago_fecha?: string;
  numero_operacion_pago?: string;
  monto_pagado?: number;
  banco_pago?: string;
  pago_observacion?: string;
  pago_registrado_fecha?: string;
  notificado_cliente: boolean;
  created_at?: string;
  updated_at?: string;
}

// Interfaces de PLAME (Planilla Mensual de Pagos)
export interface PlameTrabajador {
  id?: number;
  plame_periodo_id?: number;
  cliente_id?: number;
  tipo_documento: string;
  numero_documento: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  fecha_ingreso?: string;
  dias_laborados: number;
  horas_ordinarias: number;
  sueldo_base: number;
  asignacion_familiar: number;
  horas_extras: number;
  total_remuneracion_bruta: number;
  regimen_pensionario: "ONP" | "INTEGRA" | "PRIMA" | "PROFUTURO" | "HABITAT" | string;
  descuento_pension: number;
  retencion_renta_5ta: number;
  neto_pagar: number;
  aporte_essalud: number;
  es_valido?: boolean;
  error_validacion?: string | null;
  tieneHijos?: boolean;
}

export interface PlamePeriodo {
  id: number;
  cliente_id: number;
  cliente_ruc: string;
  periodo: string;
  total_trabajadores: number;
  total_remuneracion: number;
  total_essalud: number;
  total_onp: number;
  total_afp: number;
  total_renta_5ta: number;
  total_renta_4ta: number;
  estado: "BORRADOR" | "VALIDADO" | "ARCHIVOS_GENERADOS" | "DECLARADO";
  nps_plame?: string;
  archivo_rem_url?: string;
  archivo_jor_url?: string;
  archivo_snl_url?: string;
  created_at?: string;
  updated_at?: string;
}

export interface AnioFiscal {
  id: number;
  anio: number;
  descripcion?: string;
  es_actual: boolean;
  activo: boolean;
  total_periodos?: number | string;
  created_at?: string;
  updated_at?: string;
}

export interface PeriodoFiscal {
  id: number;
  anio_id?: number;
  anio: number;
  mes: number;
  codigo: string; // e.g. "2026-08"
  nombre: string; // e.g. "Agosto 2026"
  estado: "ABIERTO" | "CERRADO";
  es_actual: boolean;
  fecha_inicio?: string;
  fecha_fin?: string;
  activo: boolean;
  anio_descripcion?: string;
  created_at?: string;
  updated_at?: string;
}



