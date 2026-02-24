import JsBarcode from 'jsbarcode';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';

const FALLBACK_PHOTO =
  'data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"220\" height=\"220\"><rect width=\"100%\" height=\"100%\" fill=\"%23e8edf5\"/><text x=\"50%\" y=\"52%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"%2364748b\" font-family=\"Trebuchet MS\" font-size=\"22\">No Photo</text></svg>';

function IdCardPage() {
  const { barcodeId } = useParams();
  const [employee, setEmployee] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const barcodeSvgRef = useRef(null);

  useEffect(() => {
    let mounted = true;

    api
      .getEmployeeByBarcode(barcodeId)
      .then((employeeData) => {
        if (mounted) {
          setEmployee(employeeData);
        }
      })
      .catch((fetchError) => {
        if (mounted) {
          setError(fetchError.message);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, [barcodeId]);

  useEffect(() => {
    if (!employee || !barcodeSvgRef.current) {
      return;
    }

    JsBarcode(barcodeSvgRef.current, employee.barcode_id, {
      format: 'CODE128',
      width: 1,
      height: 22,
      displayValue: false,
      margin: 0,
      background: '#f8fbff'
    });
  }, [employee]);

  if (loading) {
    return <div className="id-card-page">Loading employee card...</div>;
  }

  if (error) {
    return <div className="id-card-page error-banner">{error}</div>;
  }

  if (!employee) {
    return <div className="id-card-page">Employee not found.</div>;
  }

  return (
    <div className="id-card-page">
      <div className="id-card-printable">
        <h1>Marine Dockyard(SVP)</h1>
        <div className="id-card-content">
          <div className="id-card-left">
            <img
              src={employee.photo_url || FALLBACK_PHOTO}
              alt={`${employee.name} photo`}
              className="id-card-photo"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = FALLBACK_PHOTO;
              }}
            />
            <div className="id-card-barcode-wrap">
              <svg ref={barcodeSvgRef} aria-label={`Barcode for ${employee.barcode_id}`} />
            </div>
            <p className="id-card-barcode-text">{employee.barcode_id}</p>
          </div>

          <div className="id-card-details">
            <p className="employee-name">{employee.name}</p>
            <p className="id-card-field">
              <span className="id-card-label">Aadhar:</span>
              <span className="id-card-value aadhar-value">{employee.aadhar_number || '-'}</span>
            </p>
            <p className="id-card-field">
              <span className="id-card-label">Dept:</span>
              <span className="id-card-value">{employee.department || '-'}</span>
            </p>
            <p className="id-card-field">
              <span className="id-card-label">Desig:</span>
              <span className="id-card-value">{employee.designation || '-'}</span>
            </p>
            <p className="id-card-field">
              <span className="id-card-label">Firm:</span>
              <span className="id-card-value">{employee.firm_name || '-'}</span>
            </p>
          </div>
        </div>
      </div>
      <button onClick={() => window.print()}>Print Card</button>
    </div>
  );
}

export default IdCardPage;
