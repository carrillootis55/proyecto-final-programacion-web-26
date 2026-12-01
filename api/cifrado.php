<?php

// Teléfonos privados: cifrado autenticado AES-256-GCM; la clave nunca se guarda en MySQL.
function claveTelefonos(): ?string {
    $hex = configuracionBD()['clave_cifrado'] ?? '';
    return preg_match('/^[a-f0-9]{64}$/i', $hex) ? hex2bin($hex) : null;
}

function cifrarTelefono(string $telefono): string {
    if ($telefono === '') return '';
    if (!preg_match('/^[0-9+() -]{7,25}$/', $telefono)) responder(['error'=>'Teléfono inválido.'],422);
    $clave = claveTelefonos();
    if ($clave === null) responder(['error'=>'Falta configurar la clave de cifrado de teléfonos.'],500);
    $iv = random_bytes(12);
    $tag = '';
    $cifrado = openssl_encrypt($telefono, 'aes-256-gcm', $clave, OPENSSL_RAW_DATA, $iv, $tag);
    if ($cifrado === false) responder(['error'=>'No se pudo cifrar el teléfono.'],500);
    return 'HV1' . $iv . $tag . $cifrado;
}

function descifrarTelefono(string $valor): ?string {
    if ($valor === '') return '';
    $clave = claveTelefonos();
    // Los registros binarios de versiones antiguas no se pueden identificar como AES-GCM.
    if ($clave === null || !str_starts_with($valor,'HV1') || strlen($valor)<32) return null;
    $texto = openssl_decrypt(substr($valor,31),'aes-256-gcm',$clave,OPENSSL_RAW_DATA,substr($valor,3,12),substr($valor,15,16));
    return $texto === false ? null : $texto;
}

// Solo el gestor autorizado recibe el teléfono privado. Nunca el dato binario.
function prepararTelefonoPrivado(array &$fila): void {
    if (array_key_exists('telefono', $fila)) {
        $fila['telefono'] = descifrarTelefono($fila['telefono']);
        $fila['telefono_no_legible'] = $fila['telefono'] === null;
    }
}
