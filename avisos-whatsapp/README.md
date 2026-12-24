# Avisos del grupo de clase

Escucha un solo grupo de WhatsApp y te manda al móvil lo que importa: exámenes, deberes, cambios de aula u hora y material que hay que llevar. El resto lo ignora.

- Solo lee. No escribe en WhatsApp ni marca chats como leídos.
- No usa IA: son reglas de palabras (`filter.mjs`) que corren en tu ordenador.
- Es independiente de Hermes. Se vincula como otro dispositivo de WhatsApp.

## Ponerlo en marcha

Hace falta Node 20 o superior y la app [ntfy](https://ntfy.sh) en el móvil.

```
cd avisos-whatsapp
npm install
npm run setup
npm start
```

`setup` te enseña un QR (WhatsApp > Dispositivos vinculados), te deja elegir el grupo y manda un aviso de prueba.

## Límites

- Tiene que estar encendido el ordenador. Al volver a abrirlo, WhatsApp suele entregar lo que quedó pendiente.
- No entiende audios ni fotos sin texto.
- El texto de cada aviso, sin el nombre de quien lo escribió, pasa por el servidor de ntfy.sh para llegar al móvil. El tema es secreto: no lo compartas.
- Usa Baileys, una librería no oficial. WhatsApp no la autoriza y podría limitar la cuenta.

## Ajustar qué te avisa

Las palabras están al principio de `filter.mjs`. Añade un ejemplo en `filter.test.mjs` y ejecuta `npm test`.

La sesión y la configuración se guardan en `%LOCALAPPDATA%\avisos-whatsapp`, fuera del repo. Para desvincularlo, quítalo en WhatsApp > Dispositivos vinculados.
