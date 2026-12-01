<?php
// helpers.php ampliado con roles reales (admin,
// gestor_catalogo, gestor_contenido), verificación de permisos por operación,
// tokens CSRF y respuestas JSON para el mismo origen.

// ============================================================
// CABECERAS CORS PARA ENTORNO LOCAL (XAMPP)
// ============================================================

/**
 * Responde a OPTIONS; la aplicación utiliza el mismo origen.
 */
function establecerCabeceras(): void {
    // Las páginas y las APIs se sirven desde el mismo origen; no se habilita CORS abierto.
    // Responder a preflight OPTIONS de inmediato
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

// ============================================================
// RESPUESTA JSON
// ============================================================

/**
 * Envía una respuesta en formato JSON con el código HTTP indicado y detiene la ejecución.
 */
function responder($datos, int $codigo = 200): void {
    http_response_code($codigo);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// ============================================================
// SESIÓN SEGURA
// ============================================================

/**
 * Inicia la sesión PHP de forma segura (HttpOnly, SameSite=Lax).
 * Se permite secure=false en entorno local HTTP.
 */
function iniciarSesionSegura(): void {
    if (session_status() === PHP_SESSION_NONE) {
        session_set_cookie_params([
            'lifetime' => 0,
            'path'     => '/',
            'domain'   => '',
            'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
            'httponly' => true,
            'samesite' => 'Lax'
        ]);
        session_start();
    }
}

// ============================================================
// VERIFICACIÓN DE AUTENTICACIÓN Y ROLES
// ============================================================

/**
 * Comprueba si existe una sesión de usuario activa y válida.
 * Retorna true si el usuario está autenticado, false en caso contrario.
 */
function estaAutenticado(): bool {
    iniciarSesionSegura();
    if (empty($_SESSION['hv_autenticado']) || empty($_SESSION['hv_id_usuario'])) return false;
    // Consultar el estado y rol actuales: una cuenta desactivada pierde acceso.
    static $verificada = null;
    if ($verificada !== null) return $verificada;
    try {
        $stmt = conectar()->prepare('SELECT u.nombre_usuario, u.estado, r.nombre AS rol FROM usuarios u JOIN roles r ON r.id_rol=u.id_rol WHERE u.id_usuario=:id');
        $stmt->execute(['id' => $_SESSION['hv_id_usuario']]);
        $usuario = $stmt->fetch();
        if (!$usuario || $usuario['estado'] !== 'ACTIVO') { $_SESSION = []; return $verificada = false; }
        $_SESSION['hv_rol'] = $usuario['rol'];
        $_SESSION['hv_nombre_usuario'] = $usuario['nombre_usuario'];
        return $verificada = true;
    } catch (PDOException $e) {
        error_log($e->getMessage());
        responder(['error' => 'No se pudo verificar la sesión.'], 500);
    }
}

/**
 * Retorna el rol del usuario autenticado o null si no hay sesión.
 * Roles posibles: 'admin', 'gestor_catalogo', 'gestor_contenido'.
 */
function obtenerRolSesion(): ?string {
    iniciarSesionSegura();
    return $_SESSION['hv_rol'] ?? null;
}

/**
 * Retorna el ID del usuario autenticado o null si no hay sesión.
 */
function obtenerIdUsuarioSesion(): ?int {
    iniciarSesionSegura();
    return isset($_SESSION['hv_id_usuario']) ? (int) $_SESSION['hv_id_usuario'] : null;
}

/**
 * Verifica autenticación o responde 401 y detiene.
 */
function requerirAutenticacion(): void {
    if (!estaAutenticado()) {
        responder(['error' => 'Acceso no autorizado. Inicia sesión para continuar.'], 401);
    }
}

/**
 * Verifica que el usuario autenticado tenga rol de administrador.
 * Responde 403 y detiene si no lo tiene.
 */
function requerirAdmin(): void {
    requerirAutenticacion();
    if (obtenerRolSesion() !== 'admin') {
        responder(['error' => 'Permisos insuficientes. Se requiere rol de administrador.'], 403);
    }
}

/**
 * Verifica que el usuario tenga al menos uno de los roles permitidos.
 */
function requerirRol(array $rolesPermitidos): void {
    requerirAutenticacion();
    $rolActual = obtenerRolSesion();
    if (!in_array($rolActual, $rolesPermitidos, true)) {
        responder(['error' => 'Permisos insuficientes para esta operación.'], 403);
    }
}

/**
 * Verifica si el usuario autenticado es administrador.
 * Compatible con helpers anteriores (esAdminAutenticado).
 * Comprueba el rol de la sesión vigente.
 */
function esAdminAutenticado(): bool {
    return estaAutenticado() && obtenerRolSesion() === 'admin';
}

// ============================================================
// PROTECCIÓN CSRF
// ============================================================

/**
 * Genera y almacena un token CSRF en sesión si no existe.
 * Retorna el token actual.
 */
function obtenerTokenCSRF(): string {
    iniciarSesionSegura();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * Verifica el token CSRF enviado en la cabecera X-CSRF-Token o en el cuerpo.
 * Responde 403 si no es válido.
 */
function verificarCSRF(): void {
    iniciarSesionSegura();
    $tokenRecibido = $_SERVER['HTTP_X_CSRF_TOKEN']
        ?? $_POST['csrf_token']
        ?? '';
    $tokenEsperado = $_SESSION['csrf_token'] ?? '';

    if (empty($tokenEsperado) || !hash_equals($tokenEsperado, $tokenRecibido)) {
        responder(['error' => 'Token de seguridad inválido o expirado.'], 403);
    }
}

// ============================================================
// LECTURA DE CUERPO JSON
// ============================================================

/**
 * Lee y decodifica el cuerpo de la petición como JSON.
 * Si el cuerpo no es JSON válido, responde 400 y detiene.
 */
function leerCuerpoJSON(): array {
    $cuerpo = file_get_contents('php://input');
    if ($cuerpo === false || trim($cuerpo) === '') {
        responder(['error' => 'El cuerpo de la solicitud está vacío.'], 400);
    }
    $datos = json_decode($cuerpo, true);
    if (!is_array($datos)) {
        responder(['error' => 'El cuerpo de la solicitud no es un JSON válido.'], 400);
    }
    return $datos;
}

// ============================================================
// VALIDACIÓN DE PARÁMETROS
// ============================================================

/**
 * Valida y retorna un ID entero positivo desde $_GET o responde 400.
 */
function obtenerIdGet(string $param = 'id'): int {
    $val = $_GET[$param] ?? '';
    if (!ctype_digit((string) $val) || (int) $val <= 0) {
        responder(['error' => "Parámetro '$param' inválido. Se requiere un entero positivo."], 400);
    }
    return (int) $val;
}

/**
 * Verifica que un campo de texto tenga longitud dentro de los límites.
 * Retorna el valor limpio (trim) o null si falla la validación.
 */
function validarTexto(string $valor, int $min = 1, int $max = 255): ?string {
    $limpio = trim($valor);
    $longitud = mb_strlen($limpio);
    if ($longitud < $min || $longitud > $max) {
        return null;
    }
    return $limpio;
}

/**
 * Convierte valores DECIMAL de MySQL (devueltos como string) a float.
 * Aplica a campos de precio o valores numéricos en resultados de PDO.
 */
function convertirDecimales(array &$fila, array $campos): void {
    foreach ($campos as $campo) {
        if (isset($fila[$campo])) {
            $fila[$campo] = (float) $fila[$campo];
        }
    }
}

// ============================================================
// ARCHIVOS JSON (legado - mantenido para compatibilidad)
// ============================================================

/**
 * Lee y decodifica un archivo JSON de forma segura.
 *
 */
function leerJsonArchivo(string $rutaArchivo): array {
    if (!file_exists($rutaArchivo)) {
        return [];
    }
    $contenido = @file_get_contents($rutaArchivo);
    if ($contenido === false) {
        throw new Exception("No se pudo leer el archivo de datos.");
    }
    $contenidoTrim = trim($contenido);
    if ($contenidoTrim === '') {
        return [];
    }
    $datos = json_decode($contenidoTrim, true);
    if (json_last_error() !== JSON_ERROR_NONE || !is_array($datos)) {
        throw new Exception("El archivo de datos contiene un formato JSON inválido.");
    }
    return $datos;
}

/**
 * Guarda datos en un archivo JSON con bloqueo exclusivo.
 * 
 */
function guardarJsonArchivo(string $rutaArchivo, array $datos): bool {
    $directorio = dirname($rutaArchivo);
    if (!is_dir($directorio)) {
        @mkdir($directorio, 0777, true);
    }
    $json = json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($json === false) {
        return false;
    }
    $resultado = @file_put_contents($rutaArchivo, $json, LOCK_EX);
    return $resultado !== false;
}
