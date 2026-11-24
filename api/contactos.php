<?php
/*
Gestion de mensajes de contacto.
- GET /api/contactos.php: Consulta todos los mensajes almacenados en contactos.json
  (Protegido con HTTP 401 si no está autenticado como administrador).
- GET /api/contactos.php?id={id}: Consulta un mensaje específico por su ID
  (Protegido con HTTP 401; devuelve HTTP 404 si no existe y HTTP 400 si el ID es inválido).
- POST /api/contactos.php: Recibe JSON, valida datos en el servidor,
  genera ID automático y persiste en contactos.json (Público, HTTP 201).
- Manejo de códigos HTTP: 200, 201, 400, 401, 404, 405, 422, 500.
*/

require __DIR__ . '/helpers.php';

$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$archivoContactos = __DIR__ . '/data/contactos.json';

// OPERACIONES GET (CONSULTA GENERAL Y CONSULTA POR ID)
if ($metodo === 'GET') {
    // 1. Control de acceso: los mensajes de contacto son privados y solo accesibles por un administrador autenticado
    if (!esAdminAutenticado()) {
        responder([
            'error' => 'Acceso no autorizado. Debe iniciar sesión como administrador para consultar los mensajes.'
        ], 401);
    }

    // 2. Leer registros persistidos desde el archivo JSON
    try {
        $contactos = leerJsonArchivo($archivoContactos);
    } catch (Exception $e) {
        responder(['error' => 'Error interno al leer el archivo de mensajes de contacto.'], 500);
    }

    // 3. Operación GET por ID: consultar un registro específico mediante su identificador
    if (isset($_GET['id'])) {
        $idParam = trim($_GET['id']);

        // Validación del formato del parámetro ID (debe ser un entero positivo)
        if (!ctype_digit($idParam) || (int) $idParam <= 0) {
            responder(['error' => 'Identificador de registro no válido.'], 400);
        }

        $idBuscado = (int) $idParam;

        foreach ($contactos as $c) {
            if (isset($c['id']) && (int) $c['id'] === $idBuscado) {
                responder($c, 200);
            }
        }

        // Si el identificador no existe en los registros
        responder(['error' => 'No se encontró el mensaje de contacto solicitado.'], 404);
    }

    // 4. Operación GET general: consultar todos los registros almacenados
    responder($contactos, 200);


// OPERACIÓN POST (REGISTRO PÚBLICO DE NUEVO MENSAJE)

} elseif ($metodo === 'POST') {
    // El formulario público permite registrar mensajes sin necesidad de sesión administrativa
    $cuerpo = file_get_contents('php://input');

    if ($cuerpo === false || trim($cuerpo) === '') {
        responder(['error' => 'Solicitud incorrecta. El cuerpo de la petición no puede estar vacío.'], 400);
    }

    $entrada = json_decode($cuerpo, true);

    if (!is_array($entrada)) {
        responder(['error' => 'Solicitud incorrecta. Se esperaba un cuerpo JSON válido.'], 400);
    }

    // Obtener y limpiar campos recibidos
    $nombre = trim($entrada['nombre'] ?? '');
    $email = trim($entrada['email'] ?? '');
    $asunto = trim($entrada['asunto'] ?? '');
    $mensaje = trim($entrada['mensaje'] ?? '');

    $asuntosPermitidos = ['express', 'caminata', 'premium', 'otro'];

    // Validaciones en el servidor:
    // 1. Nombre obligatorio y mínimo 3 caracteres
    // 2. Correo electrónico obligatorio con formato válido
    // 3. Asunto obligatorio y permitido
    // 4. Mensaje obligatorio y mínimo 10 caracteres
    if (
        strlen($nombre) < 3 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        !in_array($asunto, $asuntosPermitidos, true) ||
        strlen($mensaje) < 10
    ) {
        responder(['error' => 'Los datos enviados no son válidos.'], 422);
    }

    // Cargar los registros existentes
    try {
        $contactos = leerJsonArchivo($archivoContactos);
    } catch (Exception $e) {
        responder(['error' => 'Error interno al acceder al archivo de mensajes.'], 500);
    }

    // Generar el identificador en el servidor utilizando el último ID registrado más uno
    $ultimoId = 0;
    foreach ($contactos as $c) {
        if (isset($c['id']) && (int) $c['id'] > $ultimoId) {
            $ultimoId = (int) $c['id'];
        }
    }
    $nuevoId = $ultimoId + 1;

    // Obtener la fecha y hora del registro en el servidor
    $fechaServidor = date('Y-m-d H:i:s');

    // Estructurar el nuevo registro
    $nuevoRegistro = [
        'id' => $nuevoId,
        'nombre' => $nombre,
        'email' => $email,
        'asunto' => $asunto,
        'mensaje' => $mensaje,
        'fecha' => $fechaServidor
    ];

    // Agregar el nuevo contacto sin sobrescribir los registros anteriores
    $contactos[] = $nuevoRegistro;

    // Guardar los registros en el archivo JSON con manejo de error (500)
    $guardadoExitoso = guardarJsonArchivo($archivoContactos, $contactos);

    if (!$guardadoExitoso) {
        responder(['error' => 'Error interno al guardar los datos en el servidor.'], 500);
    }

    // Devolver HTTP 201 Created con el objeto recién creado
    responder($nuevoRegistro, 201);

// MÉTODOS HTTP NO PERMITIDOS (HTTP 405)

} else {
    header('Allow: GET, POST');
    responder(['error' => 'Método no permitido. Solo se permiten solicitudes GET y POST.'], 405);
}
