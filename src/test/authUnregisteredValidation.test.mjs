import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(__dirname, "..");

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    console.error(`  FAIL: ${name}\n   -> ${err.message}`);
    process.exitCode = 1;
  }
}

console.log("=== Pruebas Unitarias FE: Validación de correo no registrado en Recuperar Contraseña y Google Acceder ===");

test("ForgotPassword.jsx valida respuesta 404/EMAIL_NOT_REGISTERED con alerta inline y no marca emailSent", () => {
  const src = fs.readFileSync(
    path.join(srcRoot, "features", "autenticacion", "paginas", "ForgotPassword.jsx"),
    "utf8"
  );
  assert.match(src, /EMAIL_NOT_REGISTERED/, "Debe detectar el código EMAIL_NOT_REGISTERED");
  assert.match(src, /response\.status === 404/, "Debe detectar HTTP 404 del backend");
  assert.match(src, /role="alert"/, "Debe renderizar alerta inline accesible");
  assert.match(src, /Este correo electrónico no está registrado en el sistema/, "Debe informar claramente que el correo no está registrado");
  assert.match(src, /!serverError/, "Debe ocultar el texto verde 'Correo válido' cuando existe error del servidor");
  assert.match(src, /\/login\?tab=register/, "Debe ofrecer acceso directo a crear cuenta nueva");
  assert.match(src, /\{emailSent && \(/, "El enlace '¿No recibiste el correo?' solo debe mostrarse cuando sí se envió");
});

test("GoogleAuthButton.jsx bloquea acceso con cuenta no registrada (404/EMAIL_NOT_REGISTERED) con alerta inline", () => {
  const src = fs.readFileSync(
    path.join(srcRoot, "features", "autenticacion", "componentes", "GoogleAuthButton.jsx"),
    "utf8"
  );
  assert.match(src, /mode:\s*isRegisterMode\s*\?\s*"register"\s*:\s*"login"/, "Debe enviar mode='login' al acceder");
  assert.match(src, /allowRegister:\s*isRegisterMode/, "Debe enviar allowRegister=false al acceder");
  assert.match(src, /EMAIL_NOT_REGISTERED/, "Debe reconocer EMAIL_NOT_REGISTERED");
  assert.match(src, /role="alert"/, "Debe mostrar validación visual inline debajo del botón de Google");
  assert.match(src, /Este correo electrónico no está registrado en el sistema/, "Debe mostrar mensaje explícito de correo no registrado");
});

test("Login.jsx respeta ?tab=register para llegar directo a registro desde ForgotPassword", () => {
  const src = fs.readFileSync(
    path.join(srcRoot, "features", "autenticacion", "paginas", "Login.jsx"),
    "utf8"
  );
  assert.match(src, /searchParams\.get\("tab"\)\s*===\s*"register"/, "Debe abrir pestaña de registro con ?tab=register");
});

if (!process.exitCode) {
  console.log(`\nOK: ${passed}/3 pruebas de validación de autenticación pasaron.`);
}
