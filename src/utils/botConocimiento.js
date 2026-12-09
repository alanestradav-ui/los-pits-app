// src/utils/botConocimiento.js
// Conocimiento del bot de WhatsApp: configuración por defecto y búsqueda de PRECIOS EXACTOS.
// Regla de oro: el bot solo puede dar precios que existan aquí; si no encuentra nada, debe
// responder que lo confirmará con el encargado y preguntarle al dueño (nunca inventar).

const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
export const DIAS_SEMANA = DIAS;
export const NOMBRE_DIA = { lunes: "Lunes", martes: "Martes", miercoles: "Miércoles", jueves: "Jueves", viernes: "Viernes", sabado: "Sábado", domingo: "Domingo" };

const horarioBase = () => DIAS.reduce((acc, d) => {
  acc[d] = d === "domingo"
    ? { cerrado: true, abre: "08:00", cierra: "12:00" }
    : d === "sabado"
      ? { cerrado: false, abre: "08:00", cierra: "12:00" }
      : { cerrado: false, abre: "08:00", cierra: "17:00" };
  return acc;
}, {});

export const configuracionBotPorDefecto = () => ({
  version: 1,
  activo: false,          // el bot NO responde a nadie hasta que se active
  modoPrueba: true,       // en modo prueba solo responde a los números autorizados
  numerosPrueba: [],
  nombre: "Pitsy",
  tono: "Amable, breve y profesional. Trata de usted al cliente.",
  bienvenida: "¡Hola! 👋 Soy Pitsy, asistente virtual de Los Pits Auto Center. ¿En qué le puedo ayudar? Puedo darle precios, agendar una cita o consultar el estado de su vehículo.",
  mensajeSinRespuesta: "Déjeme confirmarlo con el encargado y en un momento le escribo. 🙏",
  mensajeTraspaso: "Con gusto le comunico con Allan, en un momento le atiende. 🙌",
  telefonoAvisos: "",
  avisosEnApp: true,
  minutosReactivar: 60,   // tras cuántos minutos sin actividad el bot vuelve a atender un chat tomado por una persona
  direccion: "",
  mapsUrl: "",
  formasPago: "Efectivo, transferencia y tarjeta",
  garantias: "",
  horario: { taller: horarioBase(), carwash: horarioBase() },
  cupos: {
    taller: { porHora: 2, porDia: 10, duracionMin: 60 },
    carwash: { porHora: 3, porDia: 20, duracionMin: 45 }
  },
  diasCerrados: [],
  catalogo: [],           // [{ id, modulo, servicio, precio, duracion, notas, activo }]
  respuestas: [],         // [{ id, tema, palabrasClave, respuesta, activo, aprendida }]
  updatedAt: ""
});

/** Completa una configuración guardada con los campos nuevos que falten (sin perder lo guardado). */
export const normalizarConfiguracionBot = (guardada) => {
  const base = configuracionBotPorDefecto();
  if (!guardada || typeof guardada !== "object" || Array.isArray(guardada)) return base;
  const horario = { ...base.horario };
  ["taller", "carwash"].forEach(m => {
    horario[m] = { ...base.horario[m] };
    DIAS.forEach(d => { horario[m][d] = { ...base.horario[m][d], ...((guardada.horario || {})[m] || {})[d] }; });
  });
  return {
    ...base,
    ...guardada,
    horario,
    cupos: {
      taller: { ...base.cupos.taller, ...((guardada.cupos || {}).taller || {}) },
      carwash: { ...base.cupos.carwash, ...((guardada.cupos || {}).carwash || {}) }
    },
    numerosPrueba: Array.isArray(guardada.numerosPrueba) ? guardada.numerosPrueba : [],
    diasCerrados: Array.isArray(guardada.diasCerrados) ? guardada.diasCerrados : [],
    catalogo: Array.isArray(guardada.catalogo) ? guardada.catalogo : [],
    respuestas: Array.isArray(guardada.respuestas) ? guardada.respuestas : []
  };
};

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
const PALABRAS_VACIAS = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "para", "por", "con", "y", "o", "a", "en", "cuanto", "cuesta", "precio", "vale", "sale", "me", "mi", "su", "que", "cual", "es", "hay", "tienen", "quiero", "necesito", "al", "lo", "le"]);
const palabras = (s) => norm(s).split(" ").filter(p => p.length > 1 && !PALABRAS_VACIAS.has(p));

/** Puntaje de coincidencia entre la consulta y un texto (0 a 1). */
const coincidencia = (consulta, texto) => {
  const q = palabras(consulta);
  const t = new Set(palabras(texto));
  if (q.length === 0 || t.size === 0) return 0;
  let aciertos = 0;
  q.forEach(p => {
    if (t.has(p)) aciertos += 1;
    else if ([...t].some(w => (w.length > 3 && p.length > 3) && (w.startsWith(p) || p.startsWith(w)))) aciertos += 0.7;
  });
  return aciertos / q.length;
};

const num = (v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };

/**
 * Busca precios EXACTOS en los datos de Los Pits App.
 * fuentes: { config, carwashPresets, paquetesServicios, workshopInventory, accesoriosInventory, totalPaquete }
 * Devuelve [{ origen, nombre, precio, detalle, stock, puntaje }] ordenado por coincidencia.
 */
export const buscarPrecios = (consulta, fuentes = {}) => {
  const q = String(consulta || "").trim();
  if (!q) return [];
  const resultados = [];
  const agregar = (r, texto) => {
    const puntaje = coincidencia(q, texto);
    if (puntaje >= 0.5 && num(r.precio) > 0) resultados.push({ ...r, precio: num(r.precio), puntaje });
  };
  const cfg = fuentes.config || {};
  (cfg.catalogo || []).filter(c => c && c.activo !== false).forEach(c =>
    agregar({ origen: c.modulo === "carwash" ? "Carwash (catálogo)" : "Mano de obra (catálogo)", nombre: c.servicio, precio: c.precio, detalle: [c.duracion ? `Duración aprox. ${c.duracion}` : "", c.notas || ""].filter(Boolean).join(" · ") }, `${c.servicio} ${c.notas || ""}`)
  );
  (fuentes.carwashPresets || []).forEach(p =>
    agregar({ origen: "Lavado (Carwash)", nombre: p.tipo, precio: p.precio, detalle: "" }, `lavado carwash ${p.tipo}`)
  );
  (fuentes.paquetesServicios || []).filter(p => p && !p.eliminado).forEach(p => {
    const total = typeof fuentes.totalPaquete === "function" ? fuentes.totalPaquete(p) : num(p.total);
    agregar({ origen: "Paquete de servicio", nombre: p.nombre, precio: total, detalle: p.descripcion || "" }, `${p.nombre} ${p.descripcion || ""}`);
  });
  (fuentes.workshopInventory || []).forEach(i =>
    agregar({ origen: "Repuesto (bodega)", nombre: `${i.name}${i.brand ? ` (${i.brand})` : ""}`, precio: i.salePrice, detalle: i.presentation || "", stock: num(i.quantity) }, `${i.name} ${i.brand || ""} ${i.code || ""}`)
  );
  (fuentes.accesoriosInventory || []).forEach(i =>
    agregar({ origen: "Accesorio", nombre: `${i.name}${i.brand ? ` (${i.brand})` : ""}`, precio: i.salePrice, detalle: i.presentation || "", stock: num(i.quantity) }, `${i.name} ${i.brand || ""} ${i.code || ""}`)
  );
  return resultados.sort((a, b) => b.puntaje - a.puntaje).slice(0, 8);
};

/** Busca una respuesta guardada en la base de respuestas. */
export const buscarRespuesta = (consulta, config) => {
  const lista = ((config && config.respuestas) || []).filter(r => r && r.activo !== false && String(r.respuesta || "").trim());
  let mejor = null;
  lista.forEach(r => {
    const texto = `${r.tema || ""} ${r.palabrasClave || ""}`;
    const p = coincidencia(consulta, texto);
    if (p >= 0.5 && (!mejor || p > mejor.puntaje)) mejor = { ...r, puntaje: p };
  });
  return mejor;
};
