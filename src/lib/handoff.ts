// Traspasos de Respi a una persona, según la guía «Reglas de traspaso de IA a asesor» de ALVAGARA.
// Cada caso dice qué tipo es, a quién pasa, si es urgente y qué mensaje de espera recibe el cliente.
// Lo comparten el servidor (decide y pasa el chat) y el navegador (muestra el resumen).

/** Quién recibe el chat. «asesor» es el asesor de la línea; «nombrado», el asesor que el cliente pidió por su nombre. */
export type Role = 'asesor' | 'supervisor' | 'tecnico' | 'comercial' | 'nombrado';
export type Kind = 'VENTA' | 'RECLAMACIÓN' | 'POSVENTA' | 'RIESGO' | 'ATENCIÓN HUMANA';
/** Mensaje que Respi envía antes de dejar de escribir. «ninguno»: no escribe nada (pregunta si es un bot). */
export type Wait = 'normal' | 'compra' | 'molesto' | 'riesgo' | 'reclamo' | 'mayorista' | 'llamada' | 'ninguno';
/** inmediato: pasa de una vez. confirmar: antes hace una o dos preguntas. no_puede: Respi no puede seguir. */
export type Moment = 'inmediato' | 'confirmar' | 'no_puede';

interface Case { label: string; kind: Kind; to: Role; urgent: boolean; wait: Wait; moment: Moment; signal: string; ask?: string }

export const CASES = {
  // 1. Riesgo: no intenta resolver.
  insultos: { label: 'Insultos o groserías', kind: 'RIESGO', to: 'supervisor', urgent: true, wait: 'riesgo', moment: 'inmediato', signal: 'palabras ofensivas, mayúsculas agresivas, «no sirven para nada»' },
  estafa: { label: 'Acusa a la tienda de estafa', kind: 'RIESGO', to: 'supervisor', urgent: true, wait: 'riesgo', moment: 'inmediato', signal: '«esto es estafa», «son ladrones», «puro fake», «me robaron»' },
  denuncia: { label: 'Amenaza con denunciar o publicar', kind: 'RIESGO', to: 'supervisor', urgent: true, wait: 'riesgo', moment: 'inmediato', signal: '«los voy a denunciar», «queja en la SIC», «lo publico en redes»' },
  legal: { label: 'Habla de abogado o policía', kind: 'RIESGO', to: 'supervisor', urgent: true, wait: 'riesgo', moment: 'inmediato', signal: '«mi abogado», «voy a poner denuncia», «policía»' },
  fraude: { label: 'Posible fraude', kind: 'RIESGO', to: 'supervisor', urgent: true, wait: 'normal', moment: 'inmediato', signal: 'factura con datos de otra persona, comprobante que parece editado, pagar con datos de un tercero' },
  molesto: { label: 'Cliente muy molesto', kind: 'RIESGO', to: 'asesor', urgent: true, wait: 'molesto', moment: 'inmediato', signal: '«es la tercera vez que pregunto», «nadie me responde», «qué mal servicio»' },
  delicada: { label: 'Situación personal delicada', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: 'emergencia, problema de salud o situación de violencia' },
  // 2. Listo para comprar: el traspaso que más dinero representa.
  pagar: { label: 'Quiere pagar ya', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«¿a qué cuenta consigno?», «pásame el Nequi», «¿me mandas el link de pago?»' },
  comprobante: { label: 'Envió o menciona un comprobante de pago', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: 'foto de una transferencia o consignación, «ya te transferí»' },
  visita: { label: 'Va a la tienda o quiere agendar una visita', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«voy hoy», «ya voy para allá», «¿puedo ir el sábado?», «agéndame para mañana»' },
  separar: { label: 'Quiere separar el equipo', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«sepáramelo», «no lo vendas, voy mañana»' },
  elige: { label: 'Eligió un producto concreto para comprar', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«me llevo el 17 Pro de 256 negro», «ese me sirve»' },
  factura_datos: { label: 'Pide los datos para la factura', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«¿a nombre de quién sale la factura?», «¿qué datos necesitas?»' },
  varios: { label: 'Compra varios equipos', kind: 'VENTA', to: 'asesor', urgent: true, wait: 'compra', moment: 'inmediato', signal: '«necesito 3 iguales»' },
  // 3. Pide una persona, una llamada o manda audios.
  persona: { label: 'Pide hablar con una persona', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«quiero hablar con alguien», «con un asesor», «con una persona real»' },
  bot: { label: 'Preguntó si habla con un bot', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'ninguno', moment: 'inmediato', signal: '«¿eres un robot?», «¿esto es automático?»' },
  llamada: { label: 'Pide una llamada', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'llamada', moment: 'inmediato', signal: '«llámame», «¿me puedes llamar?», «te dejo mi número»' },
  no_escribe: { label: 'No puede escribir', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'llamada', moment: 'inmediato', signal: '«no puedo escribir», «por escrito no»' },
  audio: { label: 'Mandó una nota de voz', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: 'una o más notas de voz' },
  llamo: { label: 'Llamó a la línea', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: true, wait: 'ninguno', moment: 'inmediato', signal: 'llamada perdida o rechazada: el asesor devuelve la llamada' },
  gerente: { label: 'Pide hablar con el gerente o el dueño', kind: 'ATENCIÓN HUMANA', to: 'supervisor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«quiero hablar con el dueño», «con el gerente»' },
  por_nombre: { label: 'Pide a un asesor por su nombre', kind: 'ATENCIÓN HUMANA', to: 'nombrado', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«quiero que me atienda Daniela», «la señorita que me atendió antes»' },
  ya_cliente: { label: 'Ya es cliente de la tienda', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'inmediato', signal: '«yo ya les compré», «soy cliente de ustedes»' },
  // 4. Posventa y reclamos: Respi nunca los resuelve ni promete una solución.
  falla: { label: 'Falla del equipo', kind: 'POSVENTA', to: 'tecnico', urgent: true, wait: 'reclamo', moment: 'inmediato', signal: '«no funciona», «se apaga solo», «la batería no dura», «no carga»' },
  garantia: { label: 'Garantía de algo que ya compró', kind: 'POSVENTA', to: 'tecnico', urgent: true, wait: 'reclamo', moment: 'inmediato', signal: '«quiero hacer valer la garantía», o pregunta cuánto dura la garantía después de comprar' },
  devolucion: { label: 'Devolución o cambio', kind: 'RECLAMACIÓN', to: 'supervisor', urgent: true, wait: 'reclamo', moment: 'inmediato', signal: '«quiero devolverlo», «quiero mi plata», «lo quiero cambiar»' },
  pedido: { label: 'Pedido que no llega', kind: 'POSVENTA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«no me ha llegado», «¿dónde está mi pedido?», «la guía no aparece»' },
  equivocado: { label: 'Le llegó un producto equivocado o golpeado', kind: 'RECLAMACIÓN', to: 'supervisor', urgent: true, wait: 'reclamo', moment: 'inmediato', signal: '«me llegó otro color», «no es lo que pedí», «llegó golpeado»' },
  cobro: { label: 'Problema con el cobro', kind: 'RECLAMACIÓN', to: 'supervisor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«me cobraron de más», «pagué dos veces», «no me aparece el pago»' },
  financiera: { label: 'Problema con la financiera', kind: 'POSVENTA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«me están cobrando una cuota que no es», «no me llegó el estado de cuenta»' },
  factura: { label: 'Problema con la factura', kind: 'POSVENTA', to: 'asesor', urgent: true, wait: 'normal', moment: 'inmediato', signal: '«no me llegó la factura», «la factura salió mal»' },
  // 5. Al confirmar el caso: primero una o dos preguntas.
  mayorista: { label: 'Mayorista', kind: 'VENTA', to: 'comercial', urgent: false, wait: 'mayorista', moment: 'confirmar', signal: '«precios para revender», «lista de distribuidor», «¿cuál es el mínimo?»', ask: 'qué referencias y cantidades quiere cotizar' },
  credito: { label: 'Crédito con problema', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«no tengo Vanti», «no soy titular», «estoy reportado», «no me alcanza el cupo», «me negaron el crédito»', ask: 'qué equipo quiere y cuánto puede dar de inicial' },
  extranjero: { label: 'Cliente extranjero', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«tengo PPT», «soy venezolano»', ask: 'qué documento tiene y si quiere crédito o contado' },
  documentos: { label: 'Envió documentos personales', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'inmediato', signal: 'foto de cédula, recibo de servicios o desprendible de pago: Respi no los revisa' },
  descuento: { label: 'Pide descuento', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«¿cuál es el último precio?», «hazme una rebaja», «si me lo dejas en tanto, lo compro»', ask: 'qué equipo y cuánto propone pagar' },
  parte_pago: { label: 'Quiere dar un equipo como parte de pago', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«¿me reciben mi celular?», «tengo una Switch para dar como parte de pago»', ask: 'qué equipo tiene, fotos y salud de la batería' },
  envio: { label: 'Envío a otra ciudad', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«soy de Pasto», «¿me lo envían?», «¿es contra entrega?»', ask: 'a qué ciudad y qué equipo quiere' },
  competencia: { label: 'Compara con el precio de otra tienda', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: '«en otro lado está más barato» y comparte el precio', ask: 'qué tienda y qué versión' },
  especial: { label: 'Pide un producto que no está en el inventario', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'confirmar', signal: 'un modelo, color o capacidad que no hay, o pide que se lo consigan, y no le sirve nada parecido', ask: 'el modelo exacto y para cuándo lo necesita' },
  empresa: { label: 'Empresa o cotización formal', kind: 'VENTA', to: 'comercial', urgent: false, wait: 'mayorista', moment: 'confirmar', signal: '«es para la empresa», «necesito cotización formal», «¿facturan a NIT?»', ask: 'cuántas unidades y los datos de la empresa' },
  // 6. Respi no puede seguir: mejor pasarla a tiempo que inventar.
  no_sabe: { label: 'Respi no tiene el dato', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'la pregunta no está en el inventario ni en la información: disponibilidad, especificaciones, fechas de llegada' },
  no_entendido: { label: 'El cliente no se siente entendido', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: '«no me entiendes», «eso no fue lo que pregunté», «ya te dije»' },
  repite: { label: 'El cliente repite la pregunta', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'la misma pregunta dos veces' },
  sin_avance: { label: 'Conversación sin avance', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'más de 8 mensajes del cliente sin llegar a un producto, un precio o una cita' },
  confuso: { label: 'Mensaje que Respi no entiende', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'texto confuso, otro idioma, solo emojis o stickers repetidos' },
  archivos: { label: 'Envió una imagen o un archivo', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'captura de otra publicación, foto de un equipo, PDF o documento' },
  precio_dudoso: { label: 'Cita un precio o promoción que Respi no puede confirmar', kind: 'VENTA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: '«en el anuncio decía $X»' },
  fuera_tema: { label: 'Insiste en un tema fuera del negocio', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'después de que Respi respondió con cortesía y volvió al tema, insiste' },
  sistema: { label: 'Respi no pudo seguir', kind: 'ATENCIÓN HUMANA', to: 'asesor', urgent: false, wait: 'normal', moment: 'no_puede', signal: 'lo decide el sistema: respuesta atrasada, precio cambiado, sin respaldo o la IA no responde' },
} as const satisfies Record<string, Case>;

export type CaseKey = keyof typeof CASES;
export const CASE_KEYS = Object.keys(CASES) as CaseKey[];
export const isCase = (x: unknown): x is CaseKey => typeof x === 'string' && x in CASES;

/** Mensajes de espera de la guía (sección 8). Ninguno menciona un traspaso. «normal» usa el que escribió el administrador. */
export const WAIT_TEXT: Record<Exclude<Wait, 'normal' | 'ninguno'>, string> = {
  compra: '¡Perfecto! Ya reviso la disponibilidad y te confirmo.',
  molesto: 'Tienes toda la razón, disculpa. Ya mismo lo reviso.',
  riesgo: 'Entiendo tu molestia y quiero resolverlo. Ya mismo lo reviso.',
  reclamo: 'Lamento lo que pasó. Mándame por favor una foto o video del problema y tu factura.',
  mayorista: 'Perfecto. Déjame revisar los precios por volumen y te confirmo.',
  llamada: 'Claro. ¿A qué número y a qué hora te queda mejor?',
};
/** Fuera de horario el traspaso queda en lista para el primer asesor que entre. */
export const AFTER_HOURS = 'Ya tengo tu solicitud. Apenas abramos te confirmo todo.';

/** El mensaje de espera de un caso. null: Respi no le escribe nada al cliente. */
export function waitMessage(key: CaseKey, normal: string, open: boolean): string | null {
  const c = CASES[key];
  if (c.wait === 'ninguno') return null;
  if (!open) return AFTER_HOURS;
  return c.wait === 'normal' ? normal.trim() || null : WAIT_TEXT[c.wait];
}

/** La lista de casos, tal como la lee la IA para decidir. Va corta: el código ya reconoce casi todos solo (SIGNALS) y cada letra gasta el cupo por minuto de la IA. */
export function casesForPrompt() {
  const keys = (m: Moment) => CASE_KEYS.filter((k) => CASES[k].moment === m && k !== 'sistema');
  const long = (m: Moment) => keys(m).map((k) => { const c = CASES[k] as Case; return `- "${k}": ${c.label.toLowerCase()} (${c.signal})${c.ask ? `. Antes pregúntale ${c.ask}; pásalo cuando responda o si ya lo dijo` : ''}`; }).join('\n');
  return `DE INMEDIATO: ${keys('inmediato').map((k) => k).join(', ')}.\n\nAL CONFIRMAR EL CASO (primero una o dos preguntas):\n${long('confirmar')}\n\nCUANDO NO PUEDES SEGUIR: ${keys('no_puede').map((k) => `"${k}" (${CASES[k].label.toLowerCase()})`).join(', ')}.`;
}

// ---------- Señales que el código reconoce solo ----------
// No dependen de lo que opine la IA. El orden importa: primero el riesgo y los reclamos, después la compra.
export const SIGNALS: [CaseKey, RegExp][] = [
  ['insultos', /\b(?:hijue?p\w*|hp\b|hdp\b|malparid\w*|gonorrea\w*|careverga\w*|idiota\w*|est[uú]pid\w*|imb[eé]cil\w*|pendej\w*|mierda\b|maric[oó]n\w*|no sirven para nada)/i],
  ['estafa', /estaf|\bladr[oó]n|\bladrones\b|\bfake\b|me robaron|son unas? ratas?/i],
  ['denuncia', /denunci|\bsic\b|superintendencia|publi(?:car|co|carlo|carlos) en (?:redes|facebook|instagram|tiktok)|escrach/i],
  ['legal', /abogad|polic[ií]a|fiscal[ií]a|\bdemand(?:a|ar|arlos)\b/i],
  ['molesto', /(?:segunda|tercera|cuarta) vez que (?:pregunto|escribo|les escribo)|nadie (?:me )?(?:responde|contesta)|(?:mal|p[eé]simo|horrible|qu[eé] mal) servicio|llevo (?:horas|rato|d[ií]as) esperando|no me (?:han )?(?:respondido|contestado)|no me (?:responden|contestan|respondieron)/i],
  ['falla', /no (?:me )?(?:prende|enciende|funciona|carga|sirve)\b|se (?:me )?apaga|se (?:me )?(?:da[ñn][oó]|rompi[oó]|tote[oó])|la bater[ií]a no (?:me )?dura|sali[oó] malo|(?:tiene|present[aó]) (?:una )?falla/i],
  // «¿Qué cubre la garantía?» es una pregunta antes de comprar: la responde Respi.
  ['garantia', /(?:hacer valer|reclamar|usar|aplicar|hacer efectiva) la garant|lo (?:llevo|mando|dejo|traigo) (?:a|por) garant/i],
  ['devolucion', /devoluci|devolver(?:lo|la|les)?\b|devuelv|reembols|quiero mi (?:plata|dinero)|(?:lo|la) quiero cambiar|cambiar(?:lo|la) por otr/i],
  ['equivocado', /me (?:lleg[oó]|enviaron|mandaron) (?:otro|otra|uno distinto|una distinta)|no es lo que (?:ped[ií]|compr[eé])|lleg[oó] (?:golpead|da[ñn]ad|rot)/i],
  ['cobro', /cobraron (?:de m[aá]s|doble|dos veces)|pagu[eé] dos veces|no me aparece el pago|cobro (?:doble|equivocado|de m[aá]s)/i],
  ['pedido', /no me ha llegado|no me lleg[oó] (?:el|mi) (?:pedido|equipo|celular|paquete)|d[oó]nde (?:est[aá]|va) mi (?:pedido|paquete|env[ií]o)|la gu[ií]a no aparece/i],
  ['financiera', /(?:me est[aá]n cobrando|me cobran) una cuota|estado de cuenta/i],
  ['factura', /no me (?:lleg[oó]|enviaron|mandaron) la factura|la factura (?:sali[oó]|est[aá]|vino) mal/i],
  ['bot', /(?:eres|es|sos|habl(?:o|ando) con|me responde|me contesta|me escribe) (?:un |una |el |la )?(?:bot|robot|chatbot|m[aá]quina|ia\b|inteligencia artificial|contestadora|programa)|\bchatbot\b|(?:esto )?es autom[aá]tico|respuesta autom[aá]tica|eres (?:real|humano|humana|una persona)|estoy hablando con (?:una persona|alguien real|un humano)|me respondi[oó] un robot/i],
  ['gerente', /(?:hablar|comunicarme|comun[ií]came) con (?:el|la) (?:due[ñn][oa]|gerente|jefe|jefa|encargad[oa]|administrador[a]?)/i],
  ['persona', /(?:hablar|comunicar(?:me|se|nos)?|comun[ií]c(?:ame|arme|a)|contactar(?:me)?|chatear|escribir(?:le)?|pas(?:ar|a|as)me) con (?:alguien|alg[uú]n|una? |el |la |los )?\s*(?:persona|humano|asesor|asesora|vendedor|vendedora|encargad|alguien)|hablar con alguien|me atiend(?:e|a) (?:una persona|alguien|un humano|un asesor)|con una persona real|(?:quiero|necesito|p[aá]same|deme|dame|busco) (?:a |con )?(?:un|una|el|al) (?:asesor|asesora|persona real|humano)|^\s*(?:un )?asesora?[\s.!,]*(?:por favor)?\s*$/im],
  ['llamada', /ll[aá]m(?:ame|enme|eme)\b|me (?:puedes|puede|pueden|podr[ií]as) llamar|me llaman\b|te dejo mi (?:n[uú]mero|cel)/i],
  ['no_escribe', /no puedo escribir|por escrito no|no s[eé] escribir/i],
  ['no_entendido', /no me entiendes|no me est[aá]s entendiendo|eso no (?:fue|es) lo que pregunt|ya te (?:lo )?dije/i],
  ['comprobante', /comprobante|soporte de pago|ya (?:te |les )?(?:pagu[eé]|consign[eé]|transfer[ií])/i],
  ['pagar', /c[oó]mo (?:te |les |le )?(?:pago|cancelo|consigno|transfiero)\b|a (?:qu[eé]|cu[aá]l) cuenta|n[uú]mero de (?:la )?cuenta|datos (?:para|de) (?:pago|pagar|consignar|transferir|la cuenta)|link de pago|p[aá]s(?:a|e)me (?:la cuenta|el link|el nequi|los datos)|me (?:mandas|env[ií]as|pasas) el (?:link|nequi)/i],
  ['separar', /sep[aá]r(?:a|e)(?:me)?(?:lo|la)\b|separ(?:arlo|arla|ármelo|ármela)|me (?:lo|la) (?:separas|separan|apartas|apartan|puedes separar|puedes apartar)|no (?:lo|la) vendas|ap[aá]rt(?:a|e)(?:me)?(?:lo|la)\b/i],
  ['factura_datos', /a nombre de qui[eé]n (?:sale |va )?la factura|qu[eé] datos (?:necesitas|necesitan|ocupas) para (?:la factura|facturar)/i],
  ['visita', /\b(?:voy|paso|pasar[eé]|ir[eé]) (?:hoy|ma[ñn]ana|ahorita|para all[aá]|en un rato|esta tarde|el (?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))|(?:hoy|ma[ñn]ana|ahorita|esta tarde) (?:paso|voy|me paso|caigo)\b|\bya voy\b|voy saliendo|ag[eé]nd(?:a|e)me|ag[eé]ndame|puedo ir (?:hoy|ma[ñn]ana|el)/i],
  ['elige', /quiero comprar(?:lo|la)\b|\b(?:lo|la) quiero comprar\b|\b(?:lo|la) llevo\b|\bquiero llevarme(?:lo|la)\b|c[oó]mo (?:hago para |puedo |lo |la )(?:compr|adquir)|me (?:lo |la )?llevo\b|\blo compro\b|\bla compro\b|(?:ese|esa) me sirve|me quedo con (?:el|la|ese|esa)/i],
];
/** Quiere saber si puede confiar en la tienda («¿cómo sé que no es una estafa?»). Es una duda antes de comprar, no una acusación. */
export const TRUST = /\b(?:como|que) (?:se que|se si|puedo (?:saber|confiar)|estoy segur[oa]|me garantiza|confio|hago para confiar)\b.{0,45}\b(?:estaf\w*|confi\w*|segur\w*|verdad|real(?:es)?|robar?|roben|robo|enga\w*|fals\w*|existen?)\b|\bno (?:es|sera|sea|son|seran|sean|vaya a ser|me (?:van|vayan) a|me ira a)\b.{0,15}\b(?:estaf\w*|robar|enganar|tumbar|falsos?|fraude)\b|\b(?:es|son|sera|seran) (?:una? )?(?:pagina |tienda |sitio |empresa |gente )?(?:segur[oa]s?|confiables?|serios?|seria|legal(?:es)?|de confianza|de verdad)\b|\b(?:me da|tengo|con) (?:mucho |mucha |algo de |un poco de )?(?:miedo|desconfianza|susto|temor|pena)\b|\bdesconfi\w*|\bestafas?\s*\?|\bya me (?:han )?estaf\w* (?:una vez|antes|en otr|por)|\bpuedo confiar\b|\bson (?:confiables|de fiar)\b/;
const ACCUSES = /\b(?:son|eres|es|parecen) (?:un[oa]?s? )?(?:ladron\w*|ratas?|estafador\w*)|\besto (?:es|parece) (?:una )?estafa\b(?!\s*\?)|\bme (?:robaron|estafaron|tumbaron)\b(?! (?:una vez|antes|en otr))/;
const bare = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const asksTrust = (text: string) => TRUST.test(bare(text)) && !ACCUSES.test(bare(text));
/** El primer caso que el cliente dejó claro en lo que acaba de escribir. */
export const signalOf = (text: string): CaseKey | null => SIGNALS.find(([k, rx]) => rx.test(text) && !(k === 'estafa' && asksTrust(text)))?.[0] ?? null;
/** Adjuntos que Respi no puede leer: el tipo de mensaje dice qué caso es. */
export const MEDIA_CASE: Record<string, CaseKey> = { ptt: 'audio', audio: 'audio', call_log: 'llamo', sticker: 'confuso' };

const plainName = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/**
 * El asesor que el cliente pidió por su nombre. Lo que escribe un cliente no le da a nadie un chat ni una línea:
 * solo cuenta quien ya atiende esa línea (attends); a cualquier otra persona del equipo no se le pasa nada.
 */
export function namedAdvisor(said: string, people: { id: string; full_name: string }[], attends: ReadonlySet<string>, except?: string): string | null {
  const text = ` ${plainName(said)} `;
  return people.find((p) => {
    const first = plainName(p.full_name.split(/\s+/)[0] ?? '').replace(/[^a-z]/g, '');
    return p.id !== except && attends.has(p.id) && first.length >= 3 && new RegExp(`[^a-z]${first}[^a-z]`).test(text);
  })?.id ?? null;
}

// ---------- Lo que propone la IA tiene que estar en lo que escribió el cliente ----------
// La IA tiende a pasar de más: «me gustaría uno no tan nuevo» no es un pedido especial. Un caso que elige la IA solo vale
// si las palabras del cliente lo respaldan; si no, Respi sigue atendiendo. Lo inmediato lo detecta el código (SIGNALS).
const POSTSALE = /compr[eé]|me (?:lleg|vendieron|entregaron|enviaron)|mi (?:pedido|equipo|celular|compra)|pedido|factura|garant|devol|cambi|cobr|da[ñn]|falla|no (?:me )?(?:prende|funciona|carga|sirve|enciende)|roto|defect|se apaga|calienta/i;
const EVIDENCE: Partial<Record<CaseKey, { test: (s: string) => boolean }>> = {
  insultos: { test: (s: string) => /(?:\b[A-ZÁÉÍÓÚÑ]{4,}\b\W*){3,}|!{3,}/.test(s) || /\b(?:hp|hdp|malparid|gonorrea|idiota|est[uú]pid|imb[eé]cil|pendej|mierda|maric|careverga|hijue|in[uú]til|basura|porquer[ií]a)/i.test(s) },
  estafa: /estaf|ladr[oó]n|ladrones|fake|me robaron|enga[ñn]|tumbad|falso|mentiros/i, denuncia: /denunc|\bsic\b|superintendencia|redes|publicar|queja formal/i,
  legal: /abogad|polic[ií]a|fiscal|demand|legal|juzgado/i, fraude: /a nombre de|de otra persona|tercero|datos de (?:mi|otr)|comprobante|editad/i,
  delicada: /emergencia|hospital|enferm|muri[oó]|falleci|violencia|accidente|amenaz|me pegan|maltrat/i,
  por_nombre: /(?:con|que me atienda|hablar con|atendi[oó]|me atendi[oó]) (?:la |el |a )?(?:señorita |señor |asesora? )?\p{Lu}\p{Ll}{2,}/u,
  molesto: /!{2,}|nadie|todav[ií]a|esperando|p[eé]sim|horrible|mal servicio|demora|cansad|hart[oa]|qu[eé] mal|no (?:me )?(?:responden|contestan|respondieron)/i,
  persona: /persona|humano|asesor|vendedor|alguien|real/i,
  bot: /bot|robot|m[aá]quina|autom[aá]tic|\bia\b|inteligencia|humano|eres real|una persona/i,
  gerente: /gerente|due[ñn][oa]|jef[ea]|encargad|administrador/i,
  llamada: /llam|ll[aá]ma/i, no_escribe: /escrib|audio|voz/i,
  documentos: /c[eé]dula|documento|recibo|desprendible|extracto|pasaporte|\bppt\b/i,
  // Preguntar qué medios reciben no es pagar: eso lo responde Respi.
  pagar: { test: (s: string) => /pag(?:ar|o|ue|arte|arles)|consign|transfer|nequi|daviplata|link de pago|n[uú]mero de cuenta/i.test(s) && !/(?:qu[eé]|cu[aá]les?) (?:medios|m[eé]todos|formas)|reciben|aceptan|se puede pagar con|puedo pagar con/i.test(s) },
  comprobante: /comprobante|transfer[ií]|consign[eé]|pagu[eé]|soporte/i,
  separar: /separ|apart|reserv/i, visita: /\b(?:voy|paso|ir[eé]|caigo|vamos)\b.*\b(?:hoy|ma[ñn]ana|tienda|all[aá]|ahorita|esta tarde|s[aá]bado|domingo|lunes|martes|mi[eé]rcoles|jueves|viernes)\b|agend|\bvisit(?:a|arlos|arles|ar)\b|\bcita\b/i,
  elige: /llevo|lo compro|la compro|me quedo con|quiero (?:ese|esa|el de|la de)|ese me sirve|esa me sirve/i,
  factura_datos: /factura/i, varios: /\b(?:\d+|dos|tres|cuatro|cinco|seis|varios|varias) (?:iguales|unidades|celulares|equipos|tel[eé]fonos)/i,
  precio_dudoso: /\$|\d{3}|anuncio|publicaci|promo|oferta|vi que|dec[ií]a/i,
  no_entendido: /entiend|no fue lo que|ya te dije|te pregunt[eé]/i,
};
/** Para los casos «al confirmar»: la pregunta de la guía ya se hizo en el último mensaje del negocio. */
const ASKED: Partial<Record<CaseKey, RegExp>> = {
  mayorista: /unidades|cu[aá]nt[oa]s|ciudad|referencias|cantidades/i, credito: /inicial|qu[eé] equipo|cu[aá]l/i, extranjero: /documento|contado|cr[eé]dito/i,
  descuento: /cu[aá]nto|propon|presupuesto|qu[eé] equipo/i, parte_pago: /fotos?|bater[ií]a|qu[eé] equipo|modelo/i, envio: /ciudad|qu[eé] equipo|d[oó]nde/i,
  competencia: /tienda|versi[oó]n|d[oó]nde/i, especial: /modelo|para cu[aá]ndo|exact/i, empresa: /unidades|empresa|cu[aá]nt[oa]s|datos|nit/i,
};
/** Datos del negocio que de verdad faltan: un consejo o una recomendación nunca son «no sé». */
const BUSINESS_FACT = /env[ií]o|enví|domicilio|garant|horario|direcci|ubicaci|cr[eé]dito|financ|medios? de pago|disponib|existenc|llega|fecha|pol[ií]tica|devoluc|factur|ciudad|repuesto|servicio t[eé]cnico/i;

export interface Pick { fresh: string; intent: string; lastOut: string; offered: boolean; reason: string; missing: string[] }
/** El caso que eligió la IA, si lo que escribió el cliente lo respalda. null: Respi sigue atendiendo. */
export function acceptPick(key: CaseKey | null, p: Pick): CaseKey | null {
  if (!key || key === 'sistema') return null;
  const c = CASES[key];
  if (c.kind === 'POSVENTA' || ['devolucion', 'equivocado', 'cobro'].includes(key)) return ['posventa', 'reclamacion', 'problema'].includes(p.intent) && POSTSALE.test(p.fresh) ? key : null;
  if (c.moment === 'confirmar') return ASKED[key]?.test(p.lastOut) && (key !== 'especial' || p.offered) ? key : null;
  if (key === 'no_sabe') return BUSINESS_FACT.test(`${p.reason} ${p.missing.join(' ')}`) ? key : null;
  const proof = EVIDENCE[key];
  return proof?.test(p.fresh) ? key : null;
}

// Lo que escribe el código cuando ningún texto de la IA pasó los controles: no afirma nada y mantiene viva la venta.
export const KEEP_GOING = 'Cuéntame un poco más para recomendarte bien:';
/** Cuando no se sabe ni de qué producto habla: no se le pregunta por un presupuesto que no viene al caso. */
/** No se entiende si lo que pide es de la tienda. */
export const UNSURE = 'Quiero entenderte bien. ALVAGARA es una empresa de tecnología: aquí te puedo ayudar con celulares, tablets, computadores, consolas y accesorios. Si es sobre otra cosa, disculpa, no nos enfocamos en eso. ¿Estás buscando alguno de estos equipos?';
export const UNCLEAR = 'Quiero ayudarte bien. ¿Me cuentas con un poco más de detalle qué necesitas?';
/** El último mensaje del negocio ya fue uno de estos: si vuelve a pasar, ahí sí hace falta una persona. */
export const wasFallback = (lastOut: string) => lastOut.startsWith(KEEP_GOING) || lastOut.includes(UNCLEAR) || lastOut.includes(UNSURE) || lastOut.includes('Déjame confirmarlo bien para no darte un dato equivocado');
/** Una respuesta segura: los productos que sí hay (sin precio ni características) o la pregunta de qué necesita. */
export function keepGoing(names: string[], knowsNeed: boolean, brand?: string) {
  if (names.length === 1) return `${KEEP_GOING} tengo el ${names[0]}. ¿Quieres que te cuente de él, o qué es lo que más te importa en el equipo?`;
  if (!names.length && brand) return `${KEEP_GOING} ¿qué presupuesto tienes en mente para tu ${brand} y qué es lo que más te importa: la cámara, la batería o el almacenamiento?`;
  if (names.length >= 2) return `${KEEP_GOING} tengo opciones como ${names.slice(0, -1).join(', ')} y ${names.at(-1)}. ¿Cuál te gustaría que te cuente primero, o qué es lo que más te importa en el equipo?`;
  return knowsNeed ? `${KEEP_GOING} ¿qué presupuesto tienes en mente y prefieres alguna marca? Así te muestro las mejores opciones.` : `${KEEP_GOING} ¿para qué lo vas a usar principalmente y qué presupuesto tienes en mente?`;
}

// ---------- Resumen para quien recibe el chat ----------
/** Primera línea del resumen: así lo reconoce la pantalla entre las notas del chat. */
export const SUMMARY_MARK = 'TRASPASO DE RESPI';
export const SECTIONS = ['PERFIL DEL CLIENTE', 'PRODUCTO O CASO', 'ANÁLISIS DE LA CONVERSACIÓN', 'INTENCIÓN DEL CLIENTE', 'OBJECIONES', 'MOTIVO DEL TRASPASO', 'ACCIÓN RECOMENDADA'] as const;
export const UNKNOWN = 'NO IDENTIFICADO';

export interface Summary { kind: Kind; urgent: boolean; to: string; sections: { title: string; lines: string[] }[] }

/** Texto de la nota: legible en cualquier lugar (exportes, otra pantalla) y fácil de leer de vuelta. */
export function summaryText(s: Summary) {
  return [`${SUMMARY_MARK} · ${s.kind} · ${s.urgent ? 'URGENTE' : 'NORMAL'}`, `Para: ${s.to}`, ...s.sections.flatMap((x) => [`■ ${x.title}`, ...x.lines.map((l) => `- ${l}`)])].join('\n');
}
/** Lee una nota de traspaso. null si la nota es otra cosa. */
export function parseSummary(body: string): Summary | null {
  const [head, to, ...rest] = body.split('\n');
  const m = head?.match(new RegExp(`^${SUMMARY_MARK} · (.+) · (URGENTE|NORMAL)$`));
  if (!m || !to?.startsWith('Para: ')) return null;
  const sections: Summary['sections'] = [];
  for (const line of rest) {
    if (line.startsWith('■ ')) sections.push({ title: line.slice(2), lines: [] });
    else if (sections.length && line.trim()) sections.at(-1)!.lines.push(line.replace(/^- /, ''));
  }
  return { kind: m[1] as Kind, urgent: m[2] === 'URGENTE', to: to.slice(6), sections };
}
