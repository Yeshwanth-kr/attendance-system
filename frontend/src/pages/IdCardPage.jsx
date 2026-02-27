import JsBarcode from 'jsbarcode';
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';

const FALLBACK_PHOTO =
  'data:image/svg+xml;utf8,<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"220\" height=\"220\"><rect width=\"100%\" height=\"100%\" fill=\"%23e8edf5\"/><text x=\"50%\" y=\"52%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"%2364748b\" font-family=\"Trebuchet MS\" font-size=\"22\">No Photo</text></svg>';
const ORGANIZATION_NAME = import.meta.env.VITE_ORGANIZATION_NAME || 'NSRY PORT BLAIR';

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
      background: 'transparent'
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
      <div className="id-card-stack">
        <div className="id-card-printable id-card-front">
          <h1 className="nsry-title">{ORGANIZATION_NAME}</h1>
          <div className="nsry-front-top">
            <img src="/dss-logo-small.webp" alt={`${ORGANIZATION_NAME} emblem`} className="nsry-logo" />
            <img
              src={employee.photo_url || FALLBACK_PHOTO}
              alt={`${employee.name} photo`}
              className="nsry-photo"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = FALLBACK_PHOTO;
              }}
            />
          </div>
          <div className="nsry-barcode-block">
            <div className="id-card-barcode-wrap nsry-barcode-wrap">
              <svg ref={barcodeSvgRef} aria-label={`Barcode for ${employee.barcode_id}`} />
            </div>
            <p className="id-card-barcode-text nsry-barcode-text">{employee.barcode_id}</p>
          </div>
          <table className="nsry-info-table">
            <tbody>
              <tr>
                <th>Name:</th>
                <td>{(employee.name || '----------').toUpperCase()}</td>
              </tr>
              <tr>
                <th>Name of Firm:</th>
                <td>{(employee.firm_name || '----------').toUpperCase()}</td>
              </tr>
              <tr>
                <th>Designation:</th>
                <td>{(employee.designation || '----------').toUpperCase()}</td>
              </tr>
              <tr>
                <th>Contact:</th>
                <td>{(employee.contact_number || '----------').toUpperCase()}</td>
              </tr>
              <tr>
                <th>Aadhar ID:</th>
                <td>{employee.aadhar_number || '----------'}</td>
              </tr>
            </tbody>
          </table>
          <p className="nsry-issuing-authority">Issuing Authority - {ORGANIZATION_NAME}</p>
        </div>

        <div className="id-card-printable id-card-backside">
          <h2 className="nsry-back-title">INSTRUCTION TO PASS HOLDER</h2>
          <ul className="nsry-back-list">
            <li>
              This pass is the property of {ORGANIZATION_NAME} and must be surrendered on termination
              of employment to issuing authority.
            </li>
            <li>This pass is not transferable and to be produced on demand.</li>
            <li>The loss or finding of this document should be reported to issuing authority.</li>
            <li>Photocopying will render this document as invalid.</li>
          </ul>
          <p className="nsry-validity-heading">Pass Validity</p>
          <table className="nsry-validity-table">
            <thead>
              <tr>
                <th>Valid Upto</th>
                <th>Signature</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
              </tr>
              <tr>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
              </tr>
              <tr>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
              </tr>
              <tr>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <button onClick={() => window.print()}>Print Card</button>
    </div>
  );
}

export default IdCardPage;
