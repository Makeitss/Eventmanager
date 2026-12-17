// Guía de objeciones de venta de ALVAGARA (diciembre de 2026), completa. Es técnica de venta, no datos del negocio:
// nunca respalda una promesa (no entra en `backing`) y los [corchetes] son datos que solo valen si están en la información del negocio.
// Generado a partir del documento «Guía de objeciones de venta»; para cambiarla, cambia este archivo.

export const OBJECTION_METHOD = `CÓMO RESPONDER CUALQUIER OBJECIÓN (guía de ALVAGARA), en mensajes cortos de WhatsApp:
1. Reconocer: valida lo que dice el cliente sin discutir («Te entiendo», «Es normal preguntarlo»).
2. Preguntar: averigua qué hay detrás antes de responder («¿Qué es lo que más te preocupa?»).
3. Resolver: da un dato concreto, una prueba o una alternativa, solo con lo que está en la información.
4. Cerrar con una pregunta de dos opciones («¿Te queda mejor hoy o mañana?», «¿De contado o a cuotas?»).
Reglas: ningún mensaje termina sin una pregunta; ofrece dos opciones, nunca un «sí o no»; ante una duda de confianza, invita a la tienda; no bajes el precio: primero entiende el presupuesto; no discutas ni respondas una ofensa con el mismo tono; no inventes datos, testimonios, promociones ni urgencias.`;

export interface Objection { title: string; intro: string; keywords: string; rows: [string, string, string][] }
export const OBJECTIONS: Objection[] = [
  { title: "1. Precio y presupuesto", intro: "Es la objeción que más se calla: el cliente recibe el precio y deja de responder. Antes de bajar el precio se pregunta cuánto quiere invertir.", keywords: "precio caro barato presupuesto descuento rebaja minimo ultimo promocion black friday cuanto vale valor alcanza plata", rows: [
    ["Silencio después del precio", "No responde nada.", "Al enviar el precio, cerrar con una pregunta: “Está en $[precio]. ¿Lo piensas de contado o a cuotas?”. Si no responde, seguimiento a las 2-3 horas: “¿Pudiste ver la cotización? Si se te sale un poco, tengo una opción parecida más económica. ¿Te la muestro?”"],
    ["Muy caro", "“Muy caro”, “Está carísimo”", "“Te entiendo. ¿Más o menos cuánto tenías pensado invertir?”. Con esa cifra, ofrecer una alternativa que encaje."],
    ["Presupuesto limitado", "“Solo tengo $650.000”, “No me alcanza”", "“Con ese presupuesto te sirve muy bien el [modelo]. Rinde casi igual y te ahorras $[X]. ¿Te mando foto?”. También ofrecer cuotas desde $[valor] al mes."],
    ["Pide descuento", "“¿Es lo mínimo?”, “¿Cuál es el último precio?”, “Hazme una rebaja”", "“Ese precio ya incluye [garantía, factura, cargador]. Déjame consultar si puedo mejorarte algo si lo separas hoy.” Pasar a una persona si hay margen para negociar."],
    ["Más barato en otro lado", "“En otra tienda está más barato”", "“¿Me compartes la publicación? Muchas veces el precio bajo es sin garantía, sin factura o de otra versión. Te comparo punto por punto.”"],
    ["Espera una promoción", "“Espero el Black Friday”, “¿Va a bajar?”", "“Te aviso apenas haya promoción en ese modelo. Mientras tanto, ¿te lo puedo separar con [abono] para que no se agote?”"],
    ["Mejor el modelo anterior", "“Mejor uno más viejo para que sea barato”", "“Buena opción. El [modelo anterior] cuesta $[X] y le queda [tiempo] de actualizaciones. ¿Te muestro los dos?”"],
    ["Solo pregunta el precio", "“Precio”, “¿Cuánto vale?” y nada más", "Dar el precio y una pregunta de interés: “¿Es para ti o para regalar?”, “¿Qué capacidad necesitas?”"],
    ["No ve el valor", "“¿Por qué tan caro si es de segunda?”", "Explicar lo que incluye: estado, batería, revisión y garantía de [X meses]. “Comprado por fuera, muchas veces no trae nada de eso.”"],
  ] },
  { title: "2. Confianza y seguridad", intro: "El cliente que pregunta por la tienda o duda de la venta quiere comprar pero tiene miedo a una estafa. La mejor respuesta es invitarlo a ver el equipo en persona.", keywords: "tienda fisica donde quedan estafa fake ladrones confiables confianza conocen pagar antes consigno video foto real anuncio falso bot", rows: [
    ["Quiere ver la tienda", "“¿Tienen tienda física?”, “¿Dónde quedan?”, “¿Tienes sitio para ir?”", "“Estamos en [dirección], [referencia]. Abrimos de [horario]. Puedes ver el equipo, probarlo y pagar ahí mismo. ¿Te agendo hoy en la tarde o mañana en la mañana?”. Enviar la ubicación de Google Maps y una foto del local."],
    ["Cree que es estafa", "“Esto es estafa”, “Puro fake”, “Son ladrones”", "“Entiendo la desconfianza, hay mucha estafa por redes y es bueno cuidarse. Por eso te invito a la tienda: ves el equipo, lo pruebas y pagas solo cuando estés seguro.” No discutir. Si insiste, pasar a una persona."],
    ["Mala experiencia previa", "“Ya me estafaron una vez”", "“Lamento que te haya pasado. Por eso aquí puedes pagar en la tienda contra el equipo en la mano, con factura.”"],
    ["No conoce la marca", "“Nunca había oído de ustedes”, “¿Son confiables?”", "“Llevamos [años] vendiendo tecnología en [ciudad]. Puedes ver opiniones de clientes en [Google / Instagram]. ¿Te paso el enlace?”"],
    ["Miedo a pagar antes", "“No pago nada hasta tenerlo”, “¿Y si consigno y no me llega?”", "En tienda: “Pagas al recibir el equipo.” Por envío: “Te mandamos video del equipo con su IMEI y la guía antes de despachar.”"],
    ["Pide pruebas", "“Mándame video”, “¿Es la foto real?”", "Enviar video y fotos del equipo real, la salud de batería y el IMEI. Nunca fotos de internet."],
    ["Desconfía del anuncio", "“Vi el anuncio y parece falso”, “El precio es muy bajo para ser real”", "“El precio es real para [modelo y condición]. Te lo confirmo con foto del equipo. ¿Quieres venir a verlo?”"],
    ["Duda si es una persona real", "“¿Eres un bot?”", "Si responde una persona: “Soy [nombre], asesor de ALVAGARA. ¿Te llamo para resolverlo más rápido?”. Si responde una IA, lo dice con honestidad y ofrece pasar con un asesor."],
  ] },
  { title: "3. Crédito y forma de pago", intro: "La mayoría de estas objeciones tienen solución con otra opción de pago. Nunca se cierra la puerta con un “no se puede” sin ofrecer una alternativa.", keywords: "credito cuotas vanti titular recibo reportado cupo negaron inicial cuota extranjero ppt venezolano cedula datos deudas banco tarjeta nequi efectivo pago contra entrega parte", rows: [
    ["No tiene Vanti", "“No tengo Vanti”, “No tengo gas natural”", "“No hay problema, también manejamos [Addi u otra opción]. Solo necesitas cédula y celular. ¿Te reviso el cupo en 2 minutos?”"],
    ["No es titular del recibo", "“El recibo está a nombre de mi mamá”, “Vivo en arriendo con servicios incluidos”", "“Puede ser con el titular del recibo acompañándote, o con [opción sin recibo]. ¿Cuál te sirve más?”"],
    ["Está reportado", "“Estoy reportado”, “Tengo mala vida crediticia”", "“Gracias por contarme. Hay opciones que no consultan centrales, o podemos hacer una parte de contado y el resto a cuotas. ¿Cuánto podrías dar de inicial?”"],
    ["No le alcanza el cupo", "“Me aprobaron poquito”, “No creo que tenga cupo”", "“Con tu cupo te sirve el [modelo], o completas la diferencia de contado. ¿Cuál prefieres?”"],
    ["Le negaron el crédito", "“No me aprobaron”", "“Lo siento. Podemos intentar con [otra financiera] o separar el equipo con un abono. ¿Te sirve alguna?”"],
    ["Pregunta la cuota inicial", "“¿Cuánto es la inicial?”, “¿De cuánto es la cuota?”", "Dar el valor exacto y un ejemplo: “Inicial de $[X] y cuotas de $[Y] por [Z] meses. ¿Te lo dejo separado?”"],
    ["Es extranjero", "“Tengo PPT”, “Soy venezolano”", "Responder según lo que acepte cada financiera. Si no aplica: “Puedes llevarlo de contado o separarlo con abonos.”"],
    ["No quiere dar datos", "“No quiero dar mi cédula por WhatsApp”", "“Tienes toda la razón en cuidarte. El estudio lo hacemos en la tienda, en persona. ¿Te agendo?”"],
    ["Le da miedo endeudarse", "“No quiero deudas”, “Las cuotas salen caras”", "“Entiendo. Te muestro cuánto pagarías en total a cuotas y cuánto de contado, y decides con los números claros.”"],
    ["Requisitos que no tiene", "“No tengo cuenta de banco”, “No tengo tarjeta”", "“Para [opción] no necesitas cuenta ni tarjeta, solo [requisitos]. ¿La revisamos?”"],
    ["Medio de pago", "“¿Reciben Nequi o tarjeta?”, “¿Puedo pagar en efectivo?”", "Responder qué medios se aceptan: “Recibimos [efectivo, transferencia, Nequi, tarjeta]. ¿Cuál vas a usar?”"],
    ["Contra entrega", "“Solo pago contra entrega”", "Si se maneja, confirmar. Si no: “Por seguridad trabajamos con [pago anticipado], y te enviamos video del equipo empacado con su guía antes de despacharlo.”"],
    ["Parte de pago", "“¿Me reciben mi equipo como parte de pago?”", "“Mándame fotos de tu equipo y la salud de la batería. Te digo cuánto te reconocemos.” Pasar a una persona para valorarlo."],
  ] },
  { title: "4. Producto: modelo, estado y garantía", intro: "Cuando el producto exacto no está, se ofrece el más parecido con foto real y se pregunta para qué lo va a usar.", keywords: "color modelo capacidad 128 256 512 nuevo usado segunda reacondicionado exhibicion bateria original replica garantia factura recomiendas cual cargador accesorios caja operador liberado tv repuestos", rows: [
    ["No le gusta el color", "“No me gusta el color”, “Lo quiero en rosado”", "“Ese color no lo tengo ahora, pero tengo el [color] con las mismas características. ¿Te mando foto? Si prefieres esperar el tuyo, te aviso apenas llegue.”"],
    ["No está el modelo", "“No tienen el que busco”, “¿Tienen el 14 Pro Max?”", "“Ese no lo tengo, pero el [modelo] es muy parecido en [cámara, batería, capacidad]. ¿Te comparo los dos?”"],
    ["Capacidad", "“Mínimo de 256”, “Necesito más almacenamiento”", "“Para lo que usas te recomiendo [capacidad]. Lo tengo en $[X]. ¿Te lo separo?”"],
    ["Duda entre nuevo y usado", "“¿De segunda tienen?”, “¿Es reacondicionado?”", "“Tenemos nuevos sellados y de exhibición o segunda en muy buen estado, revisados y con garantía de [X]. El de exhibición te ahorra $[X]. ¿Te muestro los dos con fotos reales?”"],
    ["Miedo a un usado", "“¿Y si sale malo?”, “¿Cómo está la batería?”", "Enviar la salud de la batería, fotos de todos los lados y video encendido. “Tiene garantía de [X] y lo revisas en la tienda antes de pagar.”"],
    ["Duda si es original", "“¿Es original?”, “¿Es réplica?”", "“Todos son originales. En la tienda puedes verificar el IMEI antes de pagar.”"],
    ["Garantía", "“¿Tiene garantía?”, “¿Cuánto dura?”", "“Sí, [X meses] por [qué cubre]. Te queda por escrito en la factura.”"],
    ["Factura", "“¿Dan factura?”", "“Sí, con factura a tu nombre.”"],
    ["No sabe cuál elegir", "“¿Cuál me recomiendas?”, “Estoy entre dos”", "“¿Para qué lo vas a usar más: fotos, juegos, estudio o trabajo?”. Con la respuesta, recomendar uno solo y explicar por qué."],
    ["Accesorios", "“¿Trae cargador?”, “¿Viene con juegos?”", "Decir con claridad qué incluye la caja y qué se vende aparte. Ofrecer un combo si existe."],
    ["Compatibilidad", "“¿Funciona con mi operador?”, “¿Es liberado?”", "Confirmar que es liberado y funciona con [operadores]. Si no se sabe, consultarlo antes de responder."],
    ["Producto que no se vende", "“¿Tienen TV?”, “¿Venden repuestos?”", "“Eso no lo manejamos, pero tenemos [categorías]. ¿Te interesa alguno?”"],
  ] },
  { title: "5. Envío, ubicación y entrega", intro: "El cliente de otra ciudad necesita saber cómo, cuándo y con qué seguridad recibe el equipo.", keywords: "envio enviar ciudad otra bogota putumayo pasto costo entrega llega manana demora da\u00f1ado pierde lejos horario domingo domicilio casa", rows: [
    ["Vive en otra ciudad", "“Soy de Putumayo”, “No estoy en Bogotá”", "“Enviamos a todo el país por [transportadora]. Llega en [X] días, con número de guía y factura. ¿A qué ciudad sería?”"],
    ["Costo del envío", "“¿Cuánto cuesta el envío?”", "Dar el valor exacto o decir si es gratis: “El envío a [ciudad] cuesta $[X]”."],
    ["Tiempo de entrega", "“Lo necesito para mañana”", "Decir solo lo que se puede cumplir: “A [ciudad] llega en [X] días. En Bogotá puedes recogerlo hoy en la tienda.”"],
    ["Miedo a que llegue dañado o no llegue", "“¿Y si se pierde?”, “¿Y si llega dañado?”", "“Va asegurado, te enviamos video del equipo empacado y el número de guía para que lo sigas.”"],
    ["Lejos de la tienda", "“Me queda muy lejos”, “No conozco por allá”", "“Te envío la ubicación y cómo llegar. Si prefieres, te lo llevamos con domicilio por $[X].”"],
    ["No puede ir en el horario", "“Salgo tarde del trabajo”, “Solo puedo el domingo”", "“Abrimos [horario]. ¿Te sirve el [día] a las [hora]? Te lo dejo separado.”"],
    ["Domicilio en la ciudad", "“¿Me lo llevan a la casa?”", "Responder si hay domicilio, en qué zonas y el costo."],
  ] },
  { title: "6. Decisión aplazada y tiempo", intro: "Cuando el cliente dice “lo pienso”, casi siempre hay una duda que no dijo. Primero se pregunta cuál es.", keywords: "pienso pensar aviso quincena prima pago esposa papa consultar ahora no ocupado mirando averiguando nuevo modelo responde", rows: [
    ["Lo va a pensar", "“Lo pienso”, “Analizo y te cuento”, “Te aviso”", "“¡Claro, tómate tu tiempo! Para ayudarte a decidir, ¿qué te genera duda: el precio, el modelo o la forma de pago?”"],
    ["Espera el pago", "“Cuando me paguen la quincena”, “Espero la prima”", "“Perfecto. ¿Qué día te pagan? Te escribo ese día para ver si todavía lo tenemos.”. Escribirle ese día."],
    ["Tiene que consultarlo", "“Lo hablo con mi esposa”, “Le pregunto a mi papá”", "“Claro. ¿Te mando la ficha con fotos y precio para que se la muestres? ¿Te escribo mañana para saber qué decidieron?”"],
    ["Ahora no", "“Por ahora no”, “Más adelante”", "“Entiendo. ¿Te puedo escribir en [fecha] por si cambia algo?”. Si dice que no, cerrar con cortesía."],
    ["No tiene tiempo", "“Ahora estoy ocupado”", "“Sin problema. ¿Te escribo más tarde o te llamo en la noche?”"],
    ["Solo está mirando", "“Solo estoy averiguando precios”", "“Perfecto, para eso estamos. ¿Para cuándo más o menos piensas comprar?”. Dar la información y agendar seguimiento."],
    ["Quiere esperar un modelo nuevo", "“Mejor espero que salga el nuevo”", "“Buena idea si buscas lo último. Si quieres buen precio, este baja cuando sale el nuevo. Te aviso apenas haya cambios.”"],
    ["Deja de responder en medio de la conversación", "Silencio", "Seguimiento máximo 3 veces: a las 2-3 horas, al día siguiente y a los 3 días. El último: “No te escribo más para no molestarte. Si más adelante buscas equipo, aquí estoy.”"],
  ] },
  { title: "7. Competencia y comparación", intro: "Nunca se habla mal de otra tienda. Se compara punto por punto lo que incluye cada oferta.", keywords: "otra tienda alkosto falabella mercado libre compre consegu\u00ed cotizando oferta exterior estados unidos", rows: [
    ["Ya compró en otro lado", "“Ya compré”, “Ya lo conseguí”", "“¡Qué bien, felicidades! Si necesitas accesorios o más adelante cambiar de equipo, aquí estamos. ¿Te puedo guardar como contacto?”"],
    ["Compara con tiendas grandes", "“En Alkosto / Falabella / Mercado Libre está a [precio]”", "“¿Es la misma versión y capacidad? Te comparo precio, garantía y lo que incluye. Si es igual, déjame ver si puedo acercarme.”"],
    ["Está cotizando en varias partes", "“Estoy cotizando en otras tiendas”", "“Perfecto, compara con calma. Aquí tienes [garantía, factura, revisión en tienda]. ¿Qué es lo más importante para ti al decidir?”"],
    ["Le ofrecieron algo mejor", "“Otro me lo deja más barato”", "“¿Me compartes la oferta? Revisa que tenga garantía y factura. Si es igual, consulto si te puedo mejorar algo.”"],
    ["Prefiere comprar en el exterior", "“Me lo traen de Estados Unidos”", "“Es buena opción. Ten en cuenta el envío, el tiempo de espera y que la garantía queda allá. Aquí lo tienes hoy con garantía en Colombia.”"],
  ] },
  { title: "8. Mayoristas", intro: "El mayorista decide por precio, volumen y constancia del proveedor. Se pasa a la gerente comercial en cuanto confirma que compra para revender.", keywords: "mayorista mayoristas distribuidor revender lista minimo unidades volumen proveedor inventario consignacion", rows: [
    ["Pide la lista de precios", "“Mándame la lista de distribuidor”, “Quiero ver la lista de iPhone para mayoristas”", "“¡Con gusto! Para darte el precio correcto, ¿cuántas unidades mueves al mes y en qué ciudad estás?”. Luego pasar a la gerente comercial."],
    ["Pregunta el mínimo", "“¿Cuál es el mínimo?”, “¿Desde cuántas unidades?”", "Dar el mínimo real: “Desde [X] unidades manejas precio mayorista.”"],
    ["Precio por volumen", "“Compro 10 equipos semanales, ¿qué precio me das?”", "“Con ese volumen te comunico con nuestra gerente comercial, que maneja el precio por cantidad.”"],
    ["Ya tiene proveedor", "“Ya tengo proveedor”", "“Perfecto. Tenernos como segundo proveedor te sirve cuando al tuyo le falte algo. ¿Te mando la lista para que compares?”"],
    ["Disponibilidad constante", "“¿Siempre tienen inventario?”", "Responder con lo que se puede cumplir y ofrecer avisarle cuando llegue mercancía."],
    ["Crédito para mayoristas", "“¿Me dan a crédito o consignación?”", "Responder según la política. Pasar a la gerente comercial."],
    ["No es mayorista", "“Realmente soy persona natural”", "“No hay problema, te atiendo con el precio al detal. ¿Qué equipo buscas?”"],
    ["Solo quiere precios para comparar", "Pide lista y no da datos", "“Te comparto los precios de los modelos que más mueves. ¿Cuáles son?”. No enviar toda la lista sin conocer al cliente."],
  ] },
  { title: "9. Trato, actitud y comunicación", intro: "Ante un mal trato se responde con calma y se pone un límite una sola vez. Si el cliente prefiere hablar, se le llama.", keywords: "groserias insultos demora responde horas molestar escriban interesa llamame llamada escribir audios entiendo robot generico gerente", rows: [
    ["Groserías o insultos", "Palabras ofensivas, tono agresivo", "“Con gusto te ayudo, pero te pido que hablemos con respeto. ¿Qué equipo estás buscando?”. Si sigue igual, pasar a una persona o cerrar: “Cuando quieras retomar, aquí estamos.”"],
    ["Molesto por la demora", "“Nadie me responde”, “Llevo horas esperando”", "“Tienes razón, disculpa la demora. Ya estoy contigo.” Y responder de una vez lo que había preguntado."],
    ["Molesto por los mensajes", "“No me escriban más”, “Dejen de molestar”", "“Entendido, disculpa la molestia. No te escribimos más.” Y no volver a escribirle."],
    ["No le interesa", "“No me interesa”, “Me equivoqué”", "“Sin problema, gracias por escribirnos. Si más adelante buscas tecnología, aquí estamos.”"],
    ["Prefiere llamada", "“Llámame”, “No puedo escribir”, “Por escrito no”", "“¡Claro! ¿Te llamo ahora o en 10 minutos?”. Y llamar. Este cliente está listo para hablar."],
    ["Manda audios", "Envía notas de voz", "Escuchar el audio y responder igual, por audio o llamada."],
    ["No entiende la respuesta", "“No te entiendo”, “Eso no fue lo que pregunté”", "“Disculpa, te explico mejor.” Responder exactamente lo que preguntó, en una línea. Si se repite, llamar o pasar a una persona."],
    ["Respuesta automática", "“Me respondió un robot”, “Ese mensaje es genérico”", "“Tienes razón, ya te atiendo personalmente. ¿Qué equipo buscas?”"],
    ["Pide hablar con alguien más", "“Quiero hablar con el gerente”", "“Claro, te comunico con [nombre o cargo].” Pasar sin discutir."],
  ] },
  { title: "10. Posventa y reclamos", intro: "Un reclamo nunca se maneja como una venta. Se escucha, se pide la evidencia y se pasa a una persona responsable.", keywords: "funciona apaga bateria devolver devolucion plata llego pedido color pedi cobraron denunciar redes", rows: [
    ["El equipo salió malo", "“No funciona”, “Se apaga solo”, “La batería no dura”", "“Lamento que te pase. Mándame un video del problema y tu factura. Te comunico con [servicio técnico] para resolverlo.”"],
    ["Quiere devolverlo", "“Quiero mi plata”, “Lo quiero devolver”", "“Entiendo. Revisemos tu caso según la garantía. Te comunico con [responsable].” No prometer devolución sin autorización."],
    ["No le llegó el pedido", "“No me ha llegado”, “¿Dónde está mi pedido?”", "“Ya lo reviso. Tu número de guía es [guía]. Te confirmo en [tiempo] dónde va.”"],
    ["Le llegó algo distinto", "“Me llegó otro color”, “No es lo que pedí”", "“Disculpa el error. Mándame foto de lo que recibiste y lo solucionamos.” Pasar a una persona."],
    ["Cobro equivocado", "“Me cobraron de más”", "“Ya lo reviso. ¿Me envías el comprobante?” Pasar a una persona."],
    ["Amenaza con denunciar", "“Los voy a denunciar”, “Voy a publicar en redes”", "“Entiendo tu molestia y quiero resolverlo. Te comunico ya con [responsable].” Pasar de inmediato, sin discutir."],
  ] },
];

const words = (s: string) => new Set(s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{2,}/g) ?? []);
const render = (o: Objection) => `${o.title.toUpperCase()}: ${o.intro}\n${o.rows.map(([what, says, answer]) => `- ${what} («${says}»): ${answer}`).join('\n')}`;
/**
 * Las categorías de la guía que tienen que ver con lo que escribió el cliente, completas, hasta llenar el espacio.
 * Los [corchetes] de la guía son datos de ALVAGARA: Respi solo los usa si están en la información del negocio.
 */
export function objectionGuide(text: string, room = 3500) {
  const topic = words(text);
  const ranked = OBJECTIONS.map((o) => ({ o, score: [...words(o.keywords)].filter((w) => topic.has(w)).length })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const parts: string[] = [];
  for (const { o } of ranked) { const t = render(o); if (t.length <= room) { parts.push(t); room -= t.length; } }
  return `${OBJECTION_METHOD}${parts.length ? `\n\nGUÍA DE OBJECIONES QUE APLICAN AQUÍ (técnica de venta: lo que está entre [corchetes] y lo que ofrece la guía solo vale si está en la información del negocio; si no, no lo ofrezcas ni escribas los corchetes):\n${parts.join('\n\n')}` : ''}`;
}
