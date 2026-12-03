import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Usuario } from '../models/Usuario.js';
import { Cliente } from '../models/Cliente.js';
import { AuthView } from '../views/auth.view.js';
import { ResponseView } from '../views/response.view.js';
import { config } from '../config/env.js';
import { MfaService } from '../services/mfa.service.js';
import { emailService } from '../services/email.service.js';

function parseRecoveryCodes(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/**
 * Controlador de Autenticación (Patrón MVC)
 * Orquesta el inicio de sesión, validación de credenciales, MFA y perfiles.
 */
export async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return ResponseView.error(res, 'Debe ingresar correo electrónico y contraseña', 400);
  }

  // 1. Invocar Modelo
  let user = await Usuario.findByEmail(email);

  // Soporte de alias para usuario contador principal en desarrollo/pruebas
  if (!user && (email === 'contador@contatask.pe' || email === 'guillermolozano026@gmail.com')) {
    user = await Usuario.findByEmail(email === 'contador@contatask.pe' ? 'guillermolozano026@gmail.com' : 'contador@contatask.pe');
  }

  if (!user || !user.activo) {
    return ResponseView.error(res, 'Credenciales inválidas o usuario inactivo', 401);
  }

  // 2. Verificar contraseña cifrada
  const passwordValid = bcrypt.compareSync(password, user.password_hash);
  if (!passwordValid) {
    return ResponseView.error(res, 'Credenciales inválidas o usuario inactivo', 401);
  }

  // Si el usuario pertenece a una empresa MYPE, verificar que la empresa esté activa
  if (user.rol === 'CLIENTE' && user.ruc) {
    const cliente = await Cliente.findByRuc(user.ruc);
    if (cliente && (cliente.activo === 0 || cliente.activo === false)) {
      return ResponseView.error(
        res,
        'Acceso al portal deshabilitado: Su empresa se encuentra temporalmente inactiva. Comuníquese con su estudio contable.',
        403
      );
    }
  }

  // 3. Si el usuario tiene autenticación multifactor (MFA/2FA) activa:
  if (user.mfa_enabled) {
    const mfaToken = jwt.sign(
      {
        id: user.id,
        email: user.email,
        type: 'MFA_PENDING'
      },
      config.jwtSecret,
      { expiresIn: '5m' }
    );

    return ResponseView.success(res, {
      mfaRequired: true,
      mfaToken,
      email: user.email,
      nombre: user.nombre
    });
  }

  // 4. Generar token JWT con vigencia de sesión extendida (24h por defecto)
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      rol: user.rol,
      ruc: user.ruc
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn || '24h' }
  );

  // 5. Delegar presentación a la Vista
  return AuthView.renderLogin(res, token, user);
}

/**
 * Segundo paso de login con autenticación multifactor (código TOTP de 6 dígitos o código de respaldo)
 */
export async function loginMfa(req, res) {
  const { mfaToken, code } = req.body;

  if (!mfaToken || !code) {
    return ResponseView.error(res, 'Token MFA y código de autenticación requeridos', 400);
  }

  let payload;
  try {
    payload = jwt.verify(mfaToken, config.jwtSecret);
  } catch (error) {
    return ResponseView.error(res, 'La sesión de autenticación MFA ha expirado. Por favor ingrese de nuevo.', 401);
  }

  if (payload.type !== 'MFA_PENDING') {
    return ResponseView.error(res, 'Token MFA inválido', 403);
  }

  const userMfa = await Usuario.getMfaDetails(payload.id);
  if (!userMfa || !userMfa.mfa_enabled) {
    return ResponseView.error(res, 'Usuario o estado MFA no encontrado', 404);
  }

  const cleanCode = String(code).trim();
  let verified = false;
  let usedRecoveryCode = false;

  // 1. Intentar validar como código TOTP de 6 dígitos
  if (/^\d{6}$/.test(cleanCode)) {
    verified = MfaService.verifyTOTP(cleanCode, userMfa.mfa_secret);
  }

  // 2. Si no es TOTP o falló, intentar verificar como código de recuperación (formato XXXX-XXXX)
  if (!verified) {
    const recoveryCodes = parseRecoveryCodes(userMfa.mfa_recovery_codes);
    const result = MfaService.verifyAndConsumeRecoveryCode(cleanCode, recoveryCodes);
    if (result.valid) {
      verified = true;
      usedRecoveryCode = true;
      await Usuario.updateRecoveryCodes(userMfa.id, result.remainingCodes);
    }
  }

  if (!verified) {
    return ResponseView.error(res, 'Código de verificación incorrecto o expirado.', 401);
  }

  // Obtener usuario completo
  const user = await Usuario.findById(payload.id);
  if (!user || !user.activo) {
    return ResponseView.error(res, 'Usuario inactivo o suspendido', 403);
  }

  if (user.rol === 'CLIENTE' && user.ruc) {
    const cliente = await Cliente.findByRuc(user.ruc);
    if (cliente && (cliente.activo === 0 || cliente.activo === false)) {
      return ResponseView.error(
        res,
        'Acceso al portal deshabilitado: Su empresa se encuentra temporalmente inactiva.',
        403
      );
    }
  }

  // Generar token JWT final
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      rol: user.rol,
      ruc: user.ruc
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn || '24h' }
  );

  return AuthView.renderLogin(res, token, {
    ...user,
    usedRecoveryCode
  });
}

/**
 * Consulta el estado actual de MFA del usuario autenticado
 */
export async function getMfaStatus(req, res) {
  const userMfa = await Usuario.getMfaDetails(req.user.id);
  if (!userMfa) {
    return ResponseView.error(res, 'Usuario no encontrado', 404);
  }

  const recoveryCodes = parseRecoveryCodes(userMfa.mfa_recovery_codes);

  return ResponseView.success(res, {
    mfaEnabled: Boolean(userMfa.mfa_enabled),
    mfaVerifiedAt: userMfa.mfa_verified_at,
    remainingRecoveryCodes: recoveryCodes.length
  });
}

/**
 * Inicia la configuración de MFA generando un nuevo secreto y código QR
 */
export async function setupMfa(req, res) {
  try {
    const setupData = await MfaService.setupMfa({
      email: req.user.email,
      issuer: 'ContaTask'
    });

    return ResponseView.success(res, setupData);
  } catch (error) {
    return ResponseView.error(res, 'Error al generar configuración MFA: ' + error.message, 500);
  }
}

/**
 * Valida el código TOTP inicial y activa la protección multifactor en la cuenta
 */
export async function verifyAndEnableMfa(req, res) {
  const { secret, code } = req.body;

  if (!secret || !code) {
    return ResponseView.error(res, 'Secreto y código de verificación requeridos', 400);
  }

  const isValid = MfaService.verifyTOTP(code, secret);
  if (!isValid) {
    return ResponseView.error(res, 'Código incorrecto. Compruebe la hora de su dispositivo e intente de nuevo.', 400);
  }

  const recoveryCodes = MfaService.generateRecoveryCodes(8);
  await Usuario.enableMfa(req.user.id, { secret, recoveryCodes });

  return ResponseView.success(res, {
    message: 'Autenticación multifactor activada exitosamente',
    mfaEnabled: true,
    recoveryCodes
  });
}

/**
 * Desactiva la autenticación multifactor requiriendo la contraseña del usuario
 */
export async function disableMfa(req, res) {
  const { password } = req.body;

  if (!password) {
    return ResponseView.error(res, 'Debe ingresar su contraseña actual para confirmar la desactivación', 400);
  }

  const userMfa = await Usuario.getMfaDetails(req.user.id);
  if (!userMfa) {
    return ResponseView.error(res, 'Usuario no encontrado', 404);
  }

  const passwordValid = bcrypt.compareSync(password, userMfa.password_hash);
  if (!passwordValid) {
    return ResponseView.error(res, 'Contraseña incorrecta', 400);
  }

  await Usuario.disableMfa(req.user.id);

  return ResponseView.success(res, {
    message: 'Autenticación multifactor desactivada correctamente',
    mfaEnabled: false
  });
}

/**
 * Regenera nuevos códigos de recuperación de respaldo
 */
export async function regenerateRecoveryCodes(req, res) {
  const { password } = req.body;

  if (!password) {
    return ResponseView.error(res, 'Debe ingresar su contraseña actual para regenerar los códigos', 400);
  }

  const userMfa = await Usuario.getMfaDetails(req.user.id);
  if (!userMfa || !userMfa.mfa_enabled) {
    return ResponseView.error(res, 'La autenticación multifactor no está activada en su cuenta', 400);
  }

  const passwordValid = bcrypt.compareSync(password, userMfa.password_hash);
  if (!passwordValid) {
    return ResponseView.error(res, 'Contraseña incorrecta', 400);
  }

  const recoveryCodes = MfaService.generateRecoveryCodes(8);
  await Usuario.updateRecoveryCodes(req.user.id, recoveryCodes);

  return ResponseView.success(res, {
    message: 'Nuevos códigos de recuperación generados con éxito',
    recoveryCodes
  });
}

export function getCurrentUser(req, res) {
  return AuthView.renderProfile(res, req.user);
}

/**
 * Actualizar datos de perfil del usuario autenticado (Contador o Cliente)
 */
export async function updateProfile(req, res) {
  const {
    nombre,
    email,
    telefono,
    ruc,
    empresaNombre,
    colegiatura,
    cargoTitulo,
    direccionEstudio,
    pieFirma
  } = req.body;

  if (email && email.trim()) {
    const existing = await Usuario.findByEmail(email);
    if (existing && Number(existing.id) !== Number(req.user.id)) {
      return ResponseView.error(res, 'El correo electrónico ya se encuentra registrado por otro usuario.', 400);
    }
  }

  const updatedUser = await Usuario.updateProfile(req.user.id, {
    nombre,
    email,
    telefono,
    ruc,
    empresaNombre,
    colegiatura,
    cargoTitulo,
    direccionEstudio,
    pieFirma
  });

  return AuthView.renderProfile(res, updatedUser);
}

/**
 * Modificar contraseña de la cuenta del usuario autenticado
 */
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return ResponseView.error(res, 'Debe ingresar la contraseña actual y la nueva contraseña.', 400);
  }

  if (String(newPassword).length < 6) {
    return ResponseView.error(res, 'La nueva contraseña debe tener como mínimo 6 caracteres.', 400);
  }

  const userMfa = await Usuario.getMfaDetails(req.user.id);
  if (!userMfa) {
    return ResponseView.error(res, 'Usuario no encontrado', 404);
  }

  const passwordValid = bcrypt.compareSync(currentPassword, userMfa.password_hash);
  if (!passwordValid) {
    return ResponseView.error(res, 'La contraseña actual ingresada es incorrecta.', 400);
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  await Usuario.updatePassword(req.user.id, newHash);

  return ResponseView.success(res, {
    message: 'Contraseña actualizada con éxito'
  });
}

/**
 * Solicitar código de recuperación de contraseña
 */
export async function forgotPassword(req, res) {
  const { email } = req.body;

  if (!email || !email.trim()) {
    return ResponseView.error(res, 'Debe ingresar su correo electrónico.', 400);
  }

  const cleanEmail = String(email).toLowerCase().trim();
  const user = await Usuario.findByEmail(cleanEmail);

  if (!user || !user.activo) {
    // Por seguridad, respuesta neutra para no enumerar cuentas
    return ResponseView.success(res, {
      message: 'Si el correo electrónico está registrado, recibirá un código de recuperación en breve.'
    });
  }

  // Generar código numérico de 6 dígitos
  const code = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutos

  await Usuario.setResetPasswordCode(cleanEmail, code, expiresAt);

  const smtpConfig = emailService.getConfig();
  let smtpWarning = null;

  if (!smtpConfig.isConfigured) {
    console.log('======================================================================');
    console.log(`🔐 [RECUPERACIÓN DE CONTRASEÑA - SERVIDOR SMTP NO CONFIGURADO]`);
    console.log(`📧 Destinatario: ${cleanEmail}`);
    console.log(`🔢 Código de 6 dígitos: ${code}`);
    console.log(`⏱️ Vigencia: 15 minutos`);
    console.log(`⚠️ ATENCIÓN: El servidor SMTP no tiene credenciales en backend/.env.`);
    console.log(`   Para enviar correos reales a Gmail/Outlook, configure SMTP_USER y SMTP_PASS.`);
    console.log('======================================================================');
    smtpWarning = 'El servidor de correo SMTP no está configurado en el backend (.env). Para recibir correos reales en su bandeja de entrada (Gmail, Outlook, etc.), debe configurar las credenciales SMTP en backend/.env.';
  } else {
    // Enviar correo de recuperación a través del servidor SMTP configurado
    try {
      await emailService.sendEmail({
        to: cleanEmail,
        subject: `ContaTask - Código de recuperación de contraseña: ${code}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 580px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff;">
            <div style="text-align: center; margin-bottom: 24px;">
              <h2 style="color: #1e3a8a; margin: 0;">ContaTask</h2>
              <p style="color: #64748b; font-size: 13px; margin: 4px 0 0 0;">Gestión Contable y Tributaria para MYPEs</p>
            </div>
            <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 20px;">
              <h3 style="color: #0f172a; margin-top: 0;">Recuperación de Contraseña</h3>
              <p style="color: #475569; font-size: 14px; line-height: 1.5;">
                Hola <strong>${user.nombre || 'Usuario'}</strong>, hemos recibido una solicitud para restablecer la contraseña de tu cuenta.
              </p>
              <p style="color: #64748b; font-size: 13px;">Usa el siguiente código de seguridad en la pantalla de acceso:</p>
              <div style="display: inline-block; padding: 12px 28px; background-color: #2563eb; color: #ffffff; font-size: 28px; font-weight: bold; letter-spacing: 6px; border-radius: 8px; margin: 16px 0;">
                ${code}
              </div>
              <p style="color: #94a3b8; font-size: 12px; margin-bottom: 0;">
                Este código es de un solo uso y expirará en <strong>15 minutos</strong>.
              </p>
            </div>
            <p style="color: #64748b; font-size: 12px; line-height: 1.4;">
              Si tú no solicitaste este cambio, puedes ignorar este correo de forma segura. Tu contraseña actual no cambiará hasta que ingreses este código.
            </p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">
              ContaTask &bull; Estudio Contable Lozano & Asociados
            </p>
          </div>
        `,
        text: `Tu código de recuperación de contraseña de ContaTask es: ${code}. Válido por 15 minutos.`
      });
      console.log(`✅ Correo de recuperación enviado con éxito a ${cleanEmail}`);
    } catch (err) {
      console.error('❌ Error al enviar correo SMTP de recuperación:', err.message);
      smtpWarning = `Fallo al enviar correo mediante el servidor SMTP: ${err.message}`;
    }
  }

  return ResponseView.success(res, {
    message: 'Hemos enviado un código de recuperación de 6 dígitos a su correo electrónico.',
    smtpConfigured: smtpConfig.isConfigured,
    smtpWarning
  });
}

/**
 * Validar código y restablecer contraseña
 */
export async function resetPassword(req, res) {
  const { email, code, newPassword } = req.body;

  if (!email || !code || !newPassword) {
    return ResponseView.error(res, 'Debe proporcionar correo, código de verificación y la nueva contraseña.', 400);
  }

  if (String(newPassword).length < 6) {
    return ResponseView.error(res, 'La nueva contraseña debe tener como mínimo 6 caracteres.', 400);
  }

  try {
    const newHash = bcrypt.hashSync(newPassword, 10);
    await Usuario.verifyAndResetPassword(email, code, newHash);

    return ResponseView.success(res, {
      message: '¡Contraseña restablecida exitosamente! Ya puedes iniciar sesión con tu nueva contraseña.'
    });
  } catch (err) {
    return ResponseView.error(res, err.message, 400);
  }
}

export async function getDemoUsers(_req, res) {
  const users = await Usuario.findActiveDemoUsers();
  return AuthView.renderDemoUsers(res, users);
}
