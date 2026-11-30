# EnergyID

Envíe sus lecturas de energía (potencia, consumo, producción solar...) de Gladys a [EnergyID](https://energyid.eu), la plataforma belga de seguimiento energético. Es el mismo principio que la integración EnergyID de Home Assistant: las lecturas se envían a la nube por lotes.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **EnergyID** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

1. En su portal de EnergyID, cree una **clave de aprovisionamiento** y su **secreto**.
2. En la pestaña **Configuración**, introdúzcalos (se guardan como secretos) y guarde.
3. Haga clic en **Probar la conexión**. La primera vez, EnergyID pide _asociar_ el dispositivo: abra el enlace mostrado, introduzca el código y vincule Gladys al registro (casa) correcto. Haga clic de nuevo: el estado pasa a _Conectado_.

Campos opcionales: identificador y nombre del dispositivo (cambiar el identificador obliga a asociar de nuevo) e intervalo de envío (60 s por defecto; EnergyID puede imponer el suyo).

## Uso

El dispositivo **EnergyID** (añádalo desde la pestaña Descubrimiento) indica si Gladys está conectado, cuántas lecturas se han enviado y cuántas esperan.

Una integración de Gladys solo puede leer sus propios dispositivos: usted elige lo que se envía a EnergyID con escenas (más abajo). Las lecturas se conservan en memoria mientras EnergyID no responde o el dispositivo no está asociado (5000 como máximo) y se envían en cuanto es posible. Los datos se guardan en la **nube**: hace falta conexión a internet. El servicio no está limitado a un país.

## Escenas y paneles

- **Disparador «Dispositivo EnergyID por asociar»**: EnergyID espera la asociación. Variables: enlace y código de asociación.
- **Disparador «Fallo de envío a EnergyID»**: acceso rechazado o error de red; filtro por causa. Variables: causa y mensaje. Se dispara una vez por avería.
- **Acción «Enviar una lectura a EnergyID»**: una _clave de métrica_ (letras, dígitos, guiones bajos, como `total_active_power`) y un _valor_ (un número o una variable de escena). Escena típica: disparador «un sensor de potencia cambia», acción con el nuevo valor. Salidas: clave, valor y lecturas en espera. Marque _Enviar de inmediato_ para no esperar al intervalo.
- **Acción «Enviar a EnergyID ahora»**: indica si el envío tuvo éxito y cuántas lecturas siguen en espera.
- **Widget «Estado de EnergyID»**: conexión, intervalo, registro, código de asociación si hace falta, lecturas enviadas y en espera, y botón _Enviar ahora_.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-energyid/issues).
