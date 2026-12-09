import React, { useEffect, useMemo, useState } from "react";
import { formatMoney } from "../utils/storage";
import { getTotalesPaquete } from "./ServicePackages";
import {
  configuracionBotPorDefecto, normalizarConfiguracionBot, buscarPrecios, buscarRespuesta,
  DIAS_SEMANA, NOMBRE_DIA
} from "../utils/botConocimiento";

/* ================================================================
   🤖 Bot de WhatsApp — Fase 1: configuración y conocimiento del bot.
   Aquí se define lo que el bot sabe y puede responder. El bot todavía
   NO está conectado a WhatsApp (eso es la fase de conexión con Meta).
   ================================================================ */

const nuevoId = (p) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

const s = {
  contenedor: { padding: "24px", display: "flex", flexDirection: "column", gap: "18px", width: "100%", boxSizing: "border-box", textAlign: "left" },
  tarjeta: { padding: "18px", borderRadius: "14px", border: "1px solid rgba(255,255,255,0.07)", display: "flex", flexDirection: "column", gap: "12px" },
  titulo: { fontSize: "1rem", fontWeight: 800, color: "#fff", margin: 0 },
  ayuda: { fontSize: "0.78rem", color: "var(--text-muted)", margin: 0 },
  label: { display: "block", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "5px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: "12px" },
  fila: { display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }
};

const Campo = ({ label, children, ayuda }) => (
  <div style={{ minWidth: 0 }}>
    <label style={s.label}>{label}</label>
    {children}
    {ayuda && <p style={{ ...s.ayuda, marginTop: "4px" }}>{ayuda}</p>}
  </div>
);

export default function BotWhatsapp({
  botWhatsapp,
  setBotWhatsapp,
  carwashPresets = [],
  paquetesServicios = [],
  workshopInventory = [],
  accesoriosInventory = []
}) {
  const [tab, setTab] = useState("config");
  const [borrador, setBorrador] = useState(() => normalizarConfiguracionBot(botWhatsapp));
  const [sinGuardar, setSinGuardar] = useState(false);
  const [consultaPrueba, setConsultaPrueba] = useState("");
  const [nuevoNumero, setNuevoNumero] = useState("");
  const [nuevoDiaCerrado, setNuevoDiaCerrado] = useState("");

  // Si llega una versión nueva desde otro equipo y aquí no hay cambios pendientes, se muestra
  useEffect(() => {
    if (!sinGuardar) setBorrador(normalizarConfiguracionBot(botWhatsapp));
  }, [botWhatsapp]); // eslint-disable-line react-hooks/exhaustive-deps

  const cambiar = (parche) => { setBorrador(prev => ({ ...prev, ...parche })); setSinGuardar(true); };
  const guardar = () => {
    setBotWhatsapp({ ...borrador, updatedAt: new Date().toISOString() });
    setSinGuardar(false);
    alert("✅ Configuración del bot guardada.");
  };
  const descartar = () => {
    if (!window.confirm("¿Descartar los cambios sin guardar?")) return;
    setBorrador(normalizarConfiguracionBot(botWhatsapp));
    setSinGuardar(false);
  };

  const fuentes = useMemo(() => ({
    config: borrador,
    carwashPresets,
    paquetesServicios,
    workshopInventory,
    accesoriosInventory,
    totalPaquete: (p) => { try { return getTotalesPaquete(p).total; } catch (e) { return 0; } }
  }), [borrador, carwashPresets, paquetesServicios, workshopInventory, accesoriosInventory]);

  const resultadosPrueba = useMemo(() => consultaPrueba.trim() ? buscarPrecios(consultaPrueba, fuentes) : [], [consultaPrueba, fuentes]);
  const respuestaPrueba = useMemo(() => consultaPrueba.trim() ? buscarRespuesta(consultaPrueba, borrador) : null, [consultaPrueba, borrador]);

  const tabs = [
    { id: "config", t: "⚙️ General" },
    { id: "horario", t: "🕒 Horario y citas" },
    { id: "catalogo", t: `💰 Precios mano de obra (${borrador.catalogo.length})` },
    { id: "respuestas", t: `💬 Respuestas (${borrador.respuestas.length})` },
    { id: "probar", t: "🧪 Probar precios" }
  ];

  // ---------- Catálogo ----------
  const actualizarCatalogo = (id, campo, valor) => cambiar({ catalogo: borrador.catalogo.map(c => c.id === id ? { ...c, [campo]: valor } : c) });
  const agregarServicio = () => cambiar({ catalogo: [{ id: nuevoId("srv"), modulo: "taller", servicio: "", precio: "", duracion: "", notas: "", activo: true }, ...borrador.catalogo] });
  const quitarServicio = (id) => { if (window.confirm("¿Quitar este servicio del catálogo del bot?")) cambiar({ catalogo: borrador.catalogo.filter(c => c.id !== id) }); };

  // ---------- Respuestas ----------
  const actualizarRespuesta = (id, campo, valor) => cambiar({ respuestas: borrador.respuestas.map(r => r.id === id ? { ...r, [campo]: valor } : r) });
  const agregarRespuesta = () => cambiar({ respuestas: [{ id: nuevoId("resp"), tema: "", palabrasClave: "", respuesta: "", activo: true, aprendida: false }, ...borrador.respuestas] });
  const quitarRespuesta = (id) => { if (window.confirm("¿Quitar esta respuesta?")) cambiar({ respuestas: borrador.respuestas.filter(r => r.id !== id) }); };
  const cargarRespuestasSugeridas = () => {
    const sugeridas = [
      { tema: "Horario de atención", palabrasClave: "horario hora abren cierran atienden abierto", respuesta: "" },
      { tema: "Ubicación", palabrasClave: "ubicacion direccion donde quedan llegar mapa", respuesta: "" },
      { tema: "Formas de pago", palabrasClave: "pago pagar tarjeta efectivo transferencia", respuesta: "" },
      { tema: "Garantía", palabrasClave: "garantia garantizan", respuesta: "" },
      { tema: "Tiempo de lavado", palabrasClave: "cuanto tarda lavado demora tiempo", respuesta: "" }
    ].filter(n => !borrador.respuestas.some(r => String(r.tema).toLowerCase() === n.tema.toLowerCase()))
      .map(n => ({ ...n, id: nuevoId("resp"), activo: true, aprendida: false }));
    if (sugeridas.length === 0) { alert("Ya tienes las respuestas sugeridas."); return; }
    cambiar({ respuestas: [...sugeridas, ...borrador.respuestas] });
  };

  const cupo = (m, campo, valor) => cambiar({ cupos: { ...borrador.cupos, [m]: { ...borrador.cupos[m], [campo]: valor === "" ? "" : Math.max(0, parseInt(valor) || 0) } } });
  const dia = (m, d, campo, valor) => cambiar({ horario: { ...borrador.horario, [m]: { ...borrador.horario[m], [d]: { ...borrador.horario[m][d], [campo]: valor } } } });

  const entradaChica = { padding: "6px 8px", fontSize: "0.85rem" };

  return (
    <div style={s.contenedor} className="animate-fade-in">
      <div>
        <h1 style={{ fontSize: "1.8rem", fontWeight: 800, margin: 0, color: "#fff" }}>🤖 Bot de WhatsApp</h1>
        <p style={{ margin: "4px 0 0", color: "var(--text-muted)" }}>Configura lo que el asistente virtual sabe y cómo atiende a los clientes en el +502 3271 1268.</p>
      </div>

      {/* Estado */}
      <div className="glass-panel" style={{ ...s.tarjeta, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", borderColor: "rgba(245,158,11,0.35)", background: "rgba(245,158,11,0.06)" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <div style={{ fontWeight: 800, color: "#fbbf24" }}>🔌 Conexión con WhatsApp: pendiente</div>
          <p style={s.ayuda}>El bot aún no está conectado. Mientras Meta verifica el negocio, deja lista aquí la información. Nada de esto se envía a clientes todavía.</p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "0.82rem" }}>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", color: "#fff", cursor: "pointer" }}>
            <input type="checkbox" checked={!!borrador.activo} onChange={(e) => cambiar({ activo: e.target.checked })} />
            Bot encendido
          </label>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", color: "#fff", cursor: "pointer" }}>
            <input type="checkbox" checked={!!borrador.modoPrueba} onChange={(e) => cambiar({ modoPrueba: e.target.checked })} />
            Modo prueba (solo números autorizados)
          </label>
        </div>
      </div>

      {/* Pestañas */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        {tabs.map(t => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`btn ${tab === t.id ? "btn-primary" : "btn-ghost"}`} style={{ padding: "8px 14px", fontSize: "0.85rem" }}>
            {t.t}
          </button>
        ))}
      </div>

      {/* ---------- GENERAL ---------- */}
      {tab === "config" && (
        <div className="glass-panel" style={s.tarjeta}>
          <h3 style={s.titulo}>Identidad y mensajes</h3>
          <div style={s.grid}>
            <Campo label="Nombre del bot"><input className="input-field" value={borrador.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} /></Campo>
            <Campo label="Tono"><input className="input-field" value={borrador.tono} onChange={(e) => cambiar({ tono: e.target.value })} /></Campo>
          </div>
          <Campo label="Mensaje de bienvenida"><textarea className="input-field" rows={3} value={borrador.bienvenida} onChange={(e) => cambiar({ bienvenida: e.target.value })} style={{ width: "100%", resize: "vertical" }} /></Campo>
          <div style={s.grid}>
            <Campo label="Cuando NO sabe la respuesta" ayuda="El bot dice esto al cliente y te pregunta a ti. Nunca inventa."><textarea className="input-field" rows={2} value={borrador.mensajeSinRespuesta} onChange={(e) => cambiar({ mensajeSinRespuesta: e.target.value })} style={{ width: "100%", resize: "vertical" }} /></Campo>
            <Campo label="Cuando piden hablar con una persona"><textarea className="input-field" rows={2} value={borrador.mensajeTraspaso} onChange={(e) => cambiar({ mensajeTraspaso: e.target.value })} style={{ width: "100%", resize: "vertical" }} /></Campo>
          </div>

          <h3 style={{ ...s.titulo, marginTop: "6px" }}>Información del negocio</h3>
          <div style={s.grid}>
            <Campo label="Dirección"><input className="input-field" value={borrador.direccion} onChange={(e) => cambiar({ direccion: e.target.value })} placeholder="Ej. 5a avenida 10-20, zona 1" /></Campo>
            <Campo label="Enlace de Google Maps"><input className="input-field" value={borrador.mapsUrl} onChange={(e) => cambiar({ mapsUrl: e.target.value })} placeholder="https://maps.app.goo.gl/..." /></Campo>
            <Campo label="Formas de pago"><input className="input-field" value={borrador.formasPago} onChange={(e) => cambiar({ formasPago: e.target.value })} /></Campo>
            <Campo label="Garantías"><input className="input-field" value={borrador.garantias} onChange={(e) => cambiar({ garantias: e.target.value })} placeholder="Ej. 3 meses en mano de obra" /></Campo>
          </div>

          <h3 style={{ ...s.titulo, marginTop: "6px" }}>Avisos para ti</h3>
          <div style={s.grid}>
            <Campo label="Tu número personal para avisos" ayuda="Te llegará un aviso cuando el bot no sepa algo o un cliente pida hablar contigo.">
              <input className="input-field" value={borrador.telefonoAvisos} onChange={(e) => cambiar({ telefonoAvisos: e.target.value })} placeholder="Ej. 5555-5555" />
            </Campo>
            <Campo label="Reactivar el bot en un chat tomado por ti después de (minutos sin actividad)">
              <input type="number" min="5" className="input-field" value={borrador.minutosReactivar} onChange={(e) => cambiar({ minutosReactivar: Math.max(5, parseInt(e.target.value) || 60) })} />
            </Campo>
          </div>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "0.85rem", color: "#fff" }}>
            <input type="checkbox" checked={!!borrador.avisosEnApp} onChange={(e) => cambiar({ avisosEnApp: e.target.checked })} />
            Mostrar también los avisos dentro de Los Pits App
          </label>

          <h3 style={{ ...s.titulo, marginTop: "6px" }}>Números autorizados para pruebas</h3>
          <p style={s.ayuda}>En modo prueba el bot solo contesta a estos números. Agrega el tuyo y el de tus colaboradores.</p>
          <div style={s.fila}>
            <input className="input-field" value={nuevoNumero} onChange={(e) => setNuevoNumero(e.target.value)} placeholder="Ej. 5555-5555" style={{ flex: "1 1 180px" }} />
            <button type="button" className="btn btn-secondary" onClick={() => {
              const d = nuevoNumero.replace(/\D/g, "");
              if (d.length < 8) { alert("Ingresa un número válido de 8 dígitos."); return; }
              if (borrador.numerosPrueba.includes(d)) { setNuevoNumero(""); return; }
              cambiar({ numerosPrueba: [...borrador.numerosPrueba, d] });
              setNuevoNumero("");
            }}>➕ Agregar</button>
          </div>
          <div style={s.fila}>
            {borrador.numerosPrueba.length === 0 && <span style={s.ayuda}>Aún no hay números autorizados.</span>}
            {borrador.numerosPrueba.map(n => (
              <span key={n} style={{ padding: "4px 10px", borderRadius: "999px", background: "rgba(59,130,246,0.15)", color: "#bfdbfe", fontSize: "0.82rem", display: "flex", gap: "6px", alignItems: "center" }}>
                📱 {n}
                <button type="button" onClick={() => cambiar({ numerosPrueba: borrador.numerosPrueba.filter(x => x !== n) })} style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }}>✕</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ---------- HORARIO Y CITAS ---------- */}
      {tab === "horario" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {["taller", "carwash"].map(m => (
            <div key={m} className="glass-panel" style={s.tarjeta}>
              <h3 style={s.titulo}>{m === "taller" ? "🔧 Taller" : "🧼 Carwash"}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                {DIAS_SEMANA.map(d => {
                  const h = borrador.horario[m][d];
                  return (
                    <div key={d} style={{ ...s.fila, padding: "6px 8px", borderRadius: "8px", background: "rgba(255,255,255,0.02)" }}>
                      <span style={{ width: "90px", fontWeight: 700, color: "#fff", fontSize: "0.85rem" }}>{NOMBRE_DIA[d]}</span>
                      <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        <input type="checkbox" checked={!!h.cerrado} onChange={(e) => dia(m, d, "cerrado", e.target.checked)} /> Cerrado
                      </label>
                      {!h.cerrado && (
                        <>
                          <input type="time" className="input-field" value={h.abre} onChange={(e) => dia(m, d, "abre", e.target.value)} style={{ ...entradaChica, width: "auto" }} />
                          <span style={s.ayuda}>a</span>
                          <input type="time" className="input-field" value={h.cierra} onChange={(e) => dia(m, d, "cierra", e.target.value)} style={{ ...entradaChica, width: "auto" }} />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div style={s.grid}>
                <Campo label="Citas máximas por hora"><input type="number" min="0" className="input-field" value={borrador.cupos[m].porHora} onChange={(e) => cupo(m, "porHora", e.target.value)} /></Campo>
                <Campo label="Citas máximas por día"><input type="number" min="0" className="input-field" value={borrador.cupos[m].porDia} onChange={(e) => cupo(m, "porDia", e.target.value)} /></Campo>
                <Campo label="Duración estimada de cada cita (min)"><input type="number" min="0" className="input-field" value={borrador.cupos[m].duracionMin} onChange={(e) => cupo(m, "duracionMin", e.target.value)} /></Campo>
              </div>
            </div>
          ))}
          <div className="glass-panel" style={s.tarjeta}>
            <h3 style={s.titulo}>📅 Días cerrados (feriados)</h3>
            <div style={s.fila}>
              <input type="date" className="input-field" value={nuevoDiaCerrado} onChange={(e) => setNuevoDiaCerrado(e.target.value)} style={{ width: "auto" }} />
              <button type="button" className="btn btn-secondary" onClick={() => {
                if (!nuevoDiaCerrado || borrador.diasCerrados.includes(nuevoDiaCerrado)) return;
                cambiar({ diasCerrados: [...borrador.diasCerrados, nuevoDiaCerrado].sort() });
                setNuevoDiaCerrado("");
              }}>➕ Agregar</button>
            </div>
            <div style={s.fila}>
              {borrador.diasCerrados.length === 0 && <span style={s.ayuda}>Sin días cerrados registrados.</span>}
              {borrador.diasCerrados.map(f => (
                <span key={f} style={{ padding: "4px 10px", borderRadius: "999px", background: "rgba(239,68,68,0.12)", color: "#fecaca", fontSize: "0.82rem" }}>
                  {f.split("-").reverse().join("/")} <button type="button" onClick={() => cambiar({ diasCerrados: borrador.diasCerrados.filter(x => x !== f) })} style={{ background: "none", border: "none", color: "#f87171", cursor: "pointer" }}>✕</button>
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ---------- CATÁLOGO ---------- */}
      {tab === "catalogo" && (
        <div className="glass-panel" style={s.tarjeta}>
          <div style={{ ...s.fila, justifyContent: "space-between" }}>
            <div>
              <h3 style={s.titulo}>💰 Precios exactos de mano de obra</h3>
              <p style={s.ayuda}>El bot solo da los precios de esta lista, de los lavados, de los paquetes de servicio y del inventario. Si algo no está, te pregunta a ti.</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={agregarServicio}>➕ Agregar servicio</button>
          </div>
          {borrador.catalogo.length === 0 && <div style={{ textAlign: "center", padding: "20px", color: "var(--text-muted)" }}>Aún no hay servicios. Agrega por ejemplo: cambio de aceite, frenos, afinado, diagnóstico, alineación.</div>}
          {borrador.catalogo.map(c => (
            <div key={c.id} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: "8px", padding: "10px", borderRadius: "10px", background: "rgba(255,255,255,0.02)", border: `1px solid ${c.activo === false ? "rgba(239,68,68,0.3)" : "rgba(255,255,255,0.06)"}` }}>
              <Campo label="Servicio *"><input className="input-field" value={c.servicio} onChange={(e) => actualizarCatalogo(c.id, "servicio", e.target.value)} placeholder="Ej. Cambio de aceite sintético" style={entradaChica} /></Campo>
              <Campo label="Precio (Q) *"><input type="number" min="0" step="any" className="input-field" value={c.precio} onChange={(e) => actualizarCatalogo(c.id, "precio", e.target.value)} style={entradaChica} /></Campo>
              <Campo label="Área">
                <select className="input-field" value={c.modulo} onChange={(e) => actualizarCatalogo(c.id, "modulo", e.target.value)} style={entradaChica}>
                  <option value="taller">🔧 Taller</option>
                  <option value="carwash">🧼 Carwash</option>
                </select>
              </Campo>
              <Campo label="Duración aprox."><input className="input-field" value={c.duracion} onChange={(e) => actualizarCatalogo(c.id, "duracion", e.target.value)} placeholder="Ej. 1 hora" style={entradaChica} /></Campo>
              <Campo label="Notas / qué incluye"><input className="input-field" value={c.notas} onChange={(e) => actualizarCatalogo(c.id, "notas", e.target.value)} placeholder="Ej. Incluye filtro, no incluye aceite" style={entradaChica} /></Campo>
              <div style={{ display: "flex", gap: "8px", alignItems: "flex-end", flexWrap: "wrap" }}>
                <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.8rem", color: "#fff" }}>
                  <input type="checkbox" checked={c.activo !== false} onChange={(e) => actualizarCatalogo(c.id, "activo", e.target.checked)} /> Activo
                </label>
                <button type="button" className="btn btn-ghost" onClick={() => quitarServicio(c.id)} style={{ padding: "4px 10px", color: "#f87171" }}>🗑️</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------- RESPUESTAS ---------- */}
      {tab === "respuestas" && (
        <div className="glass-panel" style={s.tarjeta}>
          <div style={{ ...s.fila, justifyContent: "space-between" }}>
            <div>
              <h3 style={s.titulo}>💬 Base de respuestas</h3>
              <p style={s.ayuda}>Respuestas fijas a preguntas frecuentes. Las que respondas cuando el bot te pregunte también se pueden guardar aquí.</p>
            </div>
            <div style={s.fila}>
              <button type="button" className="btn btn-ghost" onClick={cargarRespuestasSugeridas}>✨ Cargar sugeridas</button>
              <button type="button" className="btn btn-primary" onClick={agregarRespuesta}>➕ Agregar respuesta</button>
            </div>
          </div>
          {borrador.respuestas.length === 0 && <div style={{ textAlign: "center", padding: "20px", color: "var(--text-muted)" }}>Aún no hay respuestas. Presiona "Cargar sugeridas" para empezar.</div>}
          {borrador.respuestas.map(r => (
            <div key={r.id} style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "10px", borderRadius: "10px", background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={s.grid}>
                <Campo label="Tema"><input className="input-field" value={r.tema} onChange={(e) => actualizarRespuesta(r.id, "tema", e.target.value)} style={entradaChica} /></Campo>
                <Campo label="Palabras clave (separadas por espacio)"><input className="input-field" value={r.palabrasClave} onChange={(e) => actualizarRespuesta(r.id, "palabrasClave", e.target.value)} style={entradaChica} /></Campo>
              </div>
              <Campo label="Respuesta"><textarea className="input-field" rows={2} value={r.respuesta} onChange={(e) => actualizarRespuesta(r.id, "respuesta", e.target.value)} style={{ width: "100%", resize: "vertical" }} placeholder="Escribe aquí lo que el bot debe responder" /></Campo>
              <div style={{ ...s.fila, justifyContent: "space-between" }}>
                <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.8rem", color: "#fff" }}>
                  <input type="checkbox" checked={r.activo !== false} onChange={(e) => actualizarRespuesta(r.id, "activo", e.target.checked)} /> Activa
                  {r.aprendida && <span style={{ marginLeft: "6px", color: "#34d399" }}>· aprendida de una pregunta</span>}
                  {!String(r.respuesta || "").trim() && <span style={{ marginLeft: "6px", color: "#fbbf24" }}>· falta escribir la respuesta</span>}
                </label>
                <button type="button" className="btn btn-ghost" onClick={() => quitarRespuesta(r.id)} style={{ padding: "4px 10px", color: "#f87171" }}>🗑️ Quitar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------- PROBAR ---------- */}
      {tab === "probar" && (
        <div className="glass-panel" style={s.tarjeta}>
          <h3 style={s.titulo}>🧪 ¿Qué precio daría el bot?</h3>
          <p style={s.ayuda}>Escribe lo que preguntaría un cliente. Verás exactamente qué datos encontraría el bot. Si no encuentra nada, el bot no inventa: te pregunta a ti.</p>
          <input className="input-field" value={consultaPrueba} onChange={(e) => setConsultaPrueba(e.target.value)} placeholder="Ej. ¿Cuánto cuesta el cambio de aceite? / lavado grande / pastillas de freno" />
          {consultaPrueba.trim() && (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {respuestaPrueba && (
                <div style={{ padding: "10px 12px", borderRadius: "10px", background: "rgba(16,185,129,0.08)", border: "1px solid rgba(16,185,129,0.3)" }}>
                  <div style={{ fontSize: "0.75rem", color: "#34d399", fontWeight: 700 }}>💬 Respuesta guardada: {respuestaPrueba.tema}</div>
                  <div style={{ color: "#fff", fontSize: "0.88rem", whiteSpace: "pre-wrap" }}>{respuestaPrueba.respuesta}</div>
                </div>
              )}
              {resultadosPrueba.length === 0 && !respuestaPrueba ? (
                <div style={{ padding: "12px", borderRadius: "10px", background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.35)", color: "#fbbf24", fontSize: "0.85rem" }}>
                  ⚠️ No hay un precio registrado para esto. El bot respondería: <em>"{borrador.mensajeSinRespuesta}"</em> y te preguntaría a ti.
                </div>
              ) : resultadosPrueba.map((r, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", padding: "10px 12px", borderRadius: "10px", background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.07)" }}>
                  <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                    <div style={{ color: "#fff", fontWeight: 700 }}>{r.nombre}</div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{r.origen}{r.detalle ? ` · ${r.detalle}` : ""}{r.stock !== undefined ? ` · Existencia: ${r.stock}` : ""}</div>
                  </div>
                  <div style={{ fontWeight: 900, color: "var(--color-primary)", fontSize: "1.05rem" }}>{formatMoney(r.precio)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Barra de guardado */}
      <div style={{ position: "sticky", bottom: "10px", display: "flex", justifyContent: "flex-end", gap: "10px", flexWrap: "wrap", padding: "10px", borderRadius: "12px", background: sinGuardar ? "rgba(245,158,11,0.15)" : "transparent", border: sinGuardar ? "1px solid rgba(245,158,11,0.4)" : "none" }}>
        {sinGuardar && <span style={{ alignSelf: "center", color: "#fbbf24", fontSize: "0.85rem", fontWeight: 700, marginRight: "auto" }}>Tienes cambios sin guardar</span>}
        {sinGuardar && <button type="button" className="btn btn-ghost" onClick={descartar}>Descartar</button>}
        <button type="button" className="btn btn-primary" onClick={guardar} disabled={!sinGuardar}>💾 Guardar cambios</button>
      </div>
    </div>
  );
}

export { configuracionBotPorDefecto };
