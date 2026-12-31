// build.mjs borra la carpeta de salida antes de compilar. Vale una vacía de acá mismo, dist, o una dist-algo que ya sea una compilación.
export const salidaValida = (nombre, contenido) => /^[\w-][\w.-]*$/.test(nombre) && (!contenido.length || nombre === 'dist' || /^dist-/.test(nombre) && contenido.includes('_worker.js'));
