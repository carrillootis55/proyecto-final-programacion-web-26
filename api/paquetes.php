<?php

//2 operaciones GET:
//1. GET /api/paquetes.php, que devuelve todos los paquetes fotográficos en formato JSON (HTTP 200).
// 2. GET /api/paquetes.php?id={id}, que devuelve un paquete específico en formato JSON (HTTP 200) o un error si no se encuentra (HTTP 404).
//Si se utiliza un método HTTP distinto a GET, responde con HTTP 405 Method Not Allowed.

// Carga de funciones auxiliares reutilizables
require __DIR__ . '/helpers.php';

// Validación del método HTTP permitido
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    responder(['error' => 'Método no permitido. Solo se permite GET.'], 405);
}

// Carga del arreglo de paquetes desde la fuente de datos PHP
$paquetes = require __DIR__ . '/data/paquetes.php';

// Endpoint 2: Consulta de un paquete específico mediante su identificador
if (isset($_GET['id'])) {
    $idSolicitado = trim($_GET['id']);

    foreach ($paquetes as $paquete) {
        if ($paquete['id'] === $idSolicitado) {
            responder($paquete, 200);
        }
    }

    // Paquete no encontrado: responde con código HTTP 404
    responder(['error' => 'No se encontró el paquete solicitado.'], 404);
}

// Endpoint 1: Consulta general de todos los paquetes fotográficos
responder($paquetes, 200);

