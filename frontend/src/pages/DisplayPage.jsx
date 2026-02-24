import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';
import { formatDate, formatDateTime } from '../lib/date.js';
import { createSocket } from '../lib/socket.js';

const FALLBACK_PHOTO =
  'data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"320\" height=\"320\"><rect width=\"100%\" height=\"100%\" fill=\"%23e8edf5\"/><text x=\"50%\" y=\"52%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"%2364748b\" font-family=\"Trebuchet MS\" font-size=\"28\">No Photo</text></svg>';

function DisplayPage({ direction }) {
  const [lastEvent, setLastEvent] = useState(null);
  const [deniedEvent, setDeniedEvent] = useState(null);
  const [time, setTime] = useState(() => new Date());

  const storageKey = useMemo(() => `gatekeeper:last-event:${direction}`, [direction]);
  const deniedStorageKey = useMemo(() => `gatekeeper:last-denied:${direction}`, [direction]);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        setLastEvent(JSON.parse(saved));
      } catch {
        localStorage.removeItem(storageKey);
      }
    }

    const savedDenied = localStorage.getItem(deniedStorageKey);
    if (savedDenied) {
      try {
        setDeniedEvent(JSON.parse(savedDenied));
      } catch {
        localStorage.removeItem(deniedStorageKey);
      }
    }

    api
      .getLastEvent(direction)
      .then((eventData) => {
        if (eventData) {
          setLastEvent(eventData);
          localStorage.setItem(storageKey, JSON.stringify(eventData));
        }
      })
      .catch(() => {
        // Keep local fallback when API is temporarily unavailable.
      });
  }, [deniedStorageKey, direction, storageKey]);

  useEffect(() => {
    const socket = createSocket({
      query: {
        terminalId: direction.toLowerCase()
      }
    });
    const eventName = direction === 'IN' ? 'in-event' : 'out-event';

    socket.connect();
    socket.on(eventName, (payload) => {
      setLastEvent(payload);
      localStorage.setItem(storageKey, JSON.stringify(payload));
      setDeniedEvent(null);
      localStorage.removeItem(deniedStorageKey);
    });

    socket.on('access-denied', (payload) => {
      setDeniedEvent(payload);
      localStorage.setItem(deniedStorageKey, JSON.stringify(payload));
    });

    return () => socket.disconnect();
  }, [deniedStorageKey, direction, storageKey]);

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <main className={`display-shell ${direction === 'IN' ? 'entry' : 'exit'}`}>
      <header>
        <h1>{direction === 'IN' ? 'ENTRY TERMINAL' : 'EXIT TERMINAL'}</h1>
        <p>{formatDateTime(time)}</p>
      </header>

      <section className="display-card">
        {/* <h2>Last Event</h2> */}
        {deniedEvent ? (
          <div className="access-denied-card">
            <p className="access-denied-title">ACCESS DENIED</p>
            <p>{deniedEvent.reason || 'Invalid barcode'}</p>
            <p>Barcode: {deniedEvent.barcode_id || '-'}</p>
            <p>Time: {formatDateTime(deniedEvent.timestamp)}</p>
          </div>
        ) : lastEvent ? (
          <div className="event-data">
            <div className="event-identity">
              <img
                src={lastEvent.employee?.photo_url || FALLBACK_PHOTO}
                alt={lastEvent.employee?.name ? `${lastEvent.employee.name} photo` : 'Employee photo'}
                className="event-photo"
                onError={(event) => {
                  event.currentTarget.onerror = null;
                  event.currentTarget.src = FALLBACK_PHOTO;
                }}
              />
              <div className="event-details">
                <p className="event-name">{lastEvent.employee?.name || 'Unknown Employee'}</p>
                <p>Barcode: {lastEvent.barcode_id}</p>
                <p>Department: {lastEvent.employee?.department || '-'}</p>
                <p>Designation: {lastEvent.employee?.designation || '-'}</p>
                <p>Firm: {lastEvent.employee?.firm_name || '-'}</p>
                <p>Police Verification Validity: {formatDate(lastEvent.employee?.police_verification_validity)}</p>
                <p>Card Validity: {formatDate(lastEvent.employee?.expiry_date)}</p>
                <p>
                  Direction: <strong>{lastEvent.direction}</strong>
                </p>
                <p>Time: {formatDateTime(lastEvent.timestamp)}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="waiting">Waiting for next scan...</p>
        )}
      </section>
    </main>
  );
}

export default DisplayPage;
