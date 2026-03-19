import { useState, useCallback, useEffect } from "react";

const API = "http://localhost:3000/api";

type Provider = "EMPRESA_A" | "EMPRESA_B" | "EMPRESA_C" | "EMPRESA_D";

interface LogEntry {
  time: string;
  text: string;
}

type TruckEstado = "DISPONIBLE" | "OCUPADO" | "FUERA_DE_SERVICIO";

interface TruckDto {
  id: string;
  capacidadKg: number;
  ubicacion: string;
  estado: TruckEstado;
}

interface PendingOrderDto {
  id: string;
  provider: Provider;
  pesoKg: number;
  createdAt: number;
}

function App() {
  const [provider, setProvider] = useState<Provider>("EMPRESA_A");
  const [trackingId, setTrackingId] = useState("TRACK-001");
  const [trackingPesoKg, setTrackingPesoKg] = useState<number>(50);
  const [trackingStatus, setTrackingStatus] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [dispatchStatus, setDispatchStatus] = useState("");
  const [dispatchLoading, setDispatchLoading] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [trucks, setTrucks] = useState<TruckDto[]>([]);
  const [pending, setPending] = useState<PendingOrderDto[]>([]);

  const addLog = useCallback((text: string) => {
    const time = new Date().toLocaleTimeString("es");
    setLogs((prev) => [...prev.slice(-99), { time, text }]);
  }, []);

  const refreshTrucks = useCallback(async () => {
    try {
      const res = await fetch(`${API}/dispatch/trucks`);
      const data = await res.json();
      if (Array.isArray(data.trucks)) setTrucks(data.trucks);
      if (Array.isArray(data.pending)) setPending(data.pending);
    } catch (e) {
      addLog(`No se pudo cargar flota de camiones: ${e}`);
    }
  }, [addLog]);

  useEffect(() => {
    void refreshTrucks();
  }, [refreshTrucks]);

  const handleTrack = async () => {
    setTrackingStatus("Enviando solicitud al Broker...");
    setTrackingLoading(true);
    addLog(`Cliente envía envío a ${provider} con ID ${trackingId} (${trackingPesoKg}kg)`);

    try {
      const res = await fetch(`${API}/broker/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, trackingId, pesoKg: trackingPesoKg }),
      });
      const data = await res.json();
      addLog(`Broker respondió: ${JSON.stringify(data)}`);
      setTrackingStatus(`Estado: ${data.status} (correlationId: ${data.correlationId})`);
      await refreshTrucks();

      if (data.correlationId) {
        const delay = provider === "EMPRESA_A" ? 2500 : 400;
        setTimeout(async () => {
          try {
            const r2 = await fetch(
              `${API}/broker/result?correlationId=${encodeURIComponent(data.correlationId)}`
            );
            const d2 = await r2.json();
            addLog(`Resultado final: ${JSON.stringify(d2)}`);
            setTrackingStatus(
              d2.status === "COMPLETED"
                ? `Completado: ${d2.data?.estado ?? JSON.stringify(d2.data)}`
                : JSON.stringify(d2)
            );
          } catch (e) {
            addLog(`Error al obtener resultado: ${e}`);
            setTrackingStatus("Error al obtener resultado.");
          } finally {
            setTrackingLoading(false);
          }
        }, delay);
        return;
      }
    } catch (err) {
      addLog(`Error: ${err}`);
      setTrackingStatus("Error llamando al Broker.");
    }
    setTrackingLoading(false);
  };

  const handleDispatch = async () => {
    setDispatchStatus("Ejecutando flujo de despacho...");
    setDispatchLoading(true);
    addLog("Cliente solicita despacho inteligente para ORDER-123");

    try {
      const res = await fetch(`${API}/dispatch`, { method: "POST" });
      const data = await res.json();
      addLog(`Despacho: ${JSON.stringify(data)}`);
      setDispatchStatus(data.message || "Despacho completado.");
      if (Array.isArray(data.trucks)) setTrucks(data.trucks);
    } catch (err) {
      addLog(`Error Mediator: ${err}`);
      setDispatchStatus("Error llamando al Mediator.");
    }
    setDispatchLoading(false);
  };

  const handleAssignAndSend = async () => {
    setDispatchLoading(true);
    try {
      const res = await fetch(`${API}/dispatch/assign-and-send`, { method: "POST" });
      const data = await res.json();
      addLog(`Asignación: ${JSON.stringify(data)}`);
      if (Array.isArray(data.trucks)) setTrucks(data.trucks);
      if (Array.isArray(data.pending)) setPending(data.pending);
      setDispatchStatus(
        data.unassigned?.length
          ? `Asignado. Pendientes sin asignar: ${data.unassigned.length}`
          : "Asignado y enviado. Cola vacía."
      );
    } catch (e) {
      addLog(`Error asignación: ${e}`);
    } finally {
      setDispatchLoading(false);
    }
  };

  const handleResetDemo = async () => {
    setDispatchLoading(true);
    try {
      const res = await fetch(`${API}/dispatch/reset`, { method: "POST" });
      const data = await res.json();
      addLog(`Reset: ${JSON.stringify(data)}`);
      if (Array.isArray(data.trucks)) setTrucks(data.trucks);
      if (Array.isArray(data.pending)) setPending(data.pending);
      setDispatchStatus("Demo reiniciada.");
    } catch (e) {
      addLog(`Error reset: ${e}`);
    } finally {
      setDispatchLoading(false);
    }
  };

  return (
    <div className="app">
      <h1>Omni-Logistics Connect</h1>
      <p className="subtitle">Broker + Mediator – Demo visual</p>

      <div className="card">
        <h2>Broker – Seguimiento de envíos</h2>
        <div className="formRow">
          <div className="field">
            <label className="label">Proveedor</label>
            <select
              className="select"
              value={provider}
              onChange={(e) => setProvider(e.target.value as Provider)}
            >
              <option value="EMPRESA_A">Empresa A (SOAP – lenta ~2s)</option>
              <option value="EMPRESA_B">Empresa B (REST)</option>
              <option value="EMPRESA_C">Empresa C (CSV/FTP)</option>
              <option value="EMPRESA_D">Empresa D (Nuevo sistema)</option>
            </select>
          </div>
          <div className="field">
            <label className="label">Tracking ID</label>
            <input
              className="input"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              placeholder="TRACK-001"
            />
          </div>
          <div className="field">
            <label className="label">Peso (kg)</label>
            <input
              className="input"
              type="number"
              min={1}
              value={trackingPesoKg}
              onChange={(e) => setTrackingPesoKg(Number(e.target.value))}
            />
          </div>
          <button
            className="btn btnPrimary"
            onClick={handleTrack}
            disabled={trackingLoading}
          >
            {trackingLoading ? "Consultando…" : "Consultar tracking"}
          </button>
        </div>
        {trackingStatus && (
          <p className={`status ${trackingStatus.startsWith("Completado") ? "success" : ""}`}>
            {trackingStatus}
          </p>
        )}
      </div>

      <div className="card">
        <h2>Mediator – Despacho inteligente</h2>

        <div className="fleet">
          <div className="fleetHeader">
            <span className="fleetTitle">Flota de camiones</span>
            <div className="fleetActions">
              <button className="btn btnSecondary" onClick={refreshTrucks} disabled={dispatchLoading}>
                Actualizar
              </button>
              <button className="btn btnSecondary" onClick={handleResetDemo} disabled={dispatchLoading}>
                Reset
              </button>
            </div>
          </div>
          <div className="fleetGrid">
            {trucks.length === 0 ? (
              <span className="status">Cargando camiones…</span>
            ) : (
              trucks.map((t) => (
                <div key={t.id} className="truckCard">
                  <div className={`truckIcon ${t.estado === "DISPONIBLE" ? "ok" : "bad"}`}>
                    🚚
                  </div>
                  <div className="truckMeta">
                    <div className="truckId">{t.id}</div>
                    <div className={`truckState ${t.estado === "DISPONIBLE" ? "ok" : "bad"}`}>
                      {t.estado}
                    </div>
                    <div className="truckSmall">
                      {t.ubicacion} • {t.capacidadKg}kg
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="queue">
          <div className="queueTitle">Cola de pedidos (pendientes)</div>
          <button className="btn btnSecondary" onClick={handleAssignAndSend} disabled={dispatchLoading}>
            {dispatchLoading ? "Procesando…" : "Asignar y enviar"}
          </button>

          <div className="queueList">
            {pending.length === 0 ? (
              <span className="status">No hay pedidos pendientes.</span>
            ) : (
              pending
                .slice()
                .sort((a, b) => a.createdAt - b.createdAt)
                .map((o) => (
                  <div key={o.id} className="queueItem">
                    <span className="queueBadge">{o.provider}</span>
                    <span className="queueId">{o.id}</span>
                    <span className="queueKg">{o.pesoKg}kg</span>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="queueHint">
          Tip: crea envíos desde el Broker con 50kg (A), 100kg (B) y 200kg (D). Luego presiona “Asignar y enviar”.
        </div>

        <button className="btn btnSecondary" onClick={handleDispatch} disabled={dispatchLoading}>
          {dispatchLoading ? "Ejecutando…" : "Simular despacho simple (compat)"}
        </button>
        {dispatchStatus && <p className="status">{dispatchStatus}</p>}
      </div>

      <div className="card">
        <h2>Logs</h2>
        <div className="logBox">
          {logs.length === 0 ? (
            <span className="logTime">—</span>
          ) : (
            logs.map((entry, i) => (
              <div key={i} className="logLine">
                <span className="logTime">[{entry.time}]</span>
                {entry.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
