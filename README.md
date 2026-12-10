# Dashboard gerencial de ventas (Supabase + Render)

Sitio estático (HTML/JS) que lee y gestiona sus datos en una base relacional de Supabase.

## Archivos
- `index.html`: dashboard original (7 pestañas + proyección), ahora alimentado desde Supabase.
- `gestion.js`: sesión, CRUD (ventas, productos, clientes, líneas, canales), historial con reversión y carga inicial.
- `config.js`: URL y clave **pública** (publishable) de Supabase. No contiene secretos.
- `data/ventas_iniciales.json`: 39.597 registros históricos para la carga inicial.
- `render.yaml`: configuración del sitio estático en Render.

## Base de datos (proyecto Supabase `dashboard-ventas`)
`lineas_negocio`, `canales`, `clientes`, `productos`, `documentos` (cabecera) y `detalle_venta` (líneas),
más `historial_cambios` y `perfiles`. Todo registro tiene borrado lógico y auditoría (creó, modificó, eliminó).
Controles: RLS (lectura pública, escritura solo con sesión), sin DELETE físico desde el navegador,
formatos de código validados, unidades y venta neta con el mismo signo, y bloqueo de eliminar
catálogos con ventas activas.

## Puesta en marcha
1. Sube **el contenido de esta carpeta** a un repositorio público de GitHub (arrastrar y soltar en la web).
2. En Supabase → Authentication → URL Configuration: pon como *Site URL* la URL final de Render
   y agrégala en *Redirect URLs*. Mantén activada la confirmación de correo.
3. Abre el sitio, crea tu cuenta, confirma el correo e inicia sesión.
4. **Gestionar datos → Carga inicial → Cargar datos iniciales** (tarda 1–2 minutos; se puede repetir sin duplicar).
5. Terminada la carga, se puede eliminar `data/ventas_iniciales.json` del repositorio.
