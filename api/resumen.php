<?php

// Controlador: limita los contadores según el rol de la sesión.
require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require __DIR__ . '/modelos/Resumen.php';

establecerCabeceras();
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') responder(['error'=>'Método no permitido.'], 405);
requerirAutenticacion();
try {
    $datos = consultarResumen(conectar());
    $campos = ['contactos'];
    $rol = obtenerRolSesion();
    if (in_array($rol, ['admin','gestor_catalogo'], true)) $campos = array_merge($campos, ['paquetes','fotografos']);
    if (in_array($rol, ['admin','gestor_contenido'], true)) $campos = array_merge($campos, ['fotografias','modelos']);
    if ($rol === 'admin') $campos[] = 'usuarios';
    $salida = [];
    foreach ($campos as $campo) $salida[$campo] = (int)$datos[$campo];
    responder($salida);
} catch (PDOException $e) { error_log($e->getMessage()); responder(['error'=>'No se pudo consultar el resumen.'], 500); }
