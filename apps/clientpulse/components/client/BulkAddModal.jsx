'use client';
import { useState, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2 } from 'lucide-react';
import { AppContext } from '../../context/AppContext';
import { useTheme } from '../../hooks/useTheme';
import { api } from '../../api/client';

export function BulkAddModal({ isOpen, onClose }) {
  const { isDark } = useTheme();
  const { refreshAll } = useContext(AppContext);
  const [rows, setRows] = useState([{ id: 1, name: '', email: '', contract_value: '', license_end_date: '', region: '' }]);
  const [mode, setMode] = useState('rows'); // 'rows' or 'raw'
  const [rawText, setRawText] = useState('');
  const [globalRegion, setGlobalRegion] = useState('US');
  const [globalCsm, setGlobalCsm] = useState('');
  const [duplicateAction, setDuplicateAction] = useState('update');
  const [csms, setCsms] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      api.get('/admin/users').then(data => {
        setCsms(data.filter(u => u.role === 'CSM' || u.role === 'Team Lead' || u.role === 'Account Manager'));
      }).catch(err => console.error(err));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const addRow = () => {
    setRows([...rows, { id: Date.now(), name: '', email: '', contract_value: '', license_end_date: '', region: '' }]);
  };

  const removeRow = (id) => {
    if (rows.length > 1) {
      setRows(rows.filter(r => r.id !== id));
    }
  };

  const updateRow = (id, field, value) => {
    setRows(rows.map(r => r.id === id ? { ...r, [field]: value } : r));
  };

  const handleSubmit = async () => {
    let csvData = 'Client Name,Primary Email,ACV,Date of Expiry,Region,CSM ID\n';
    
    if (mode === 'raw') {
      const lines = rawText.split('\n').map(l => l.trim()).filter(Boolean);
      lines.forEach(line => {
        const parts = line.replace(/"/g, '').split('\t').map(p => p.trim()).filter(Boolean);
        if (parts.length === 0) return;
        
        let name = parts[0] || '';
        let email = '';
        let acv = '';
        let date = '';
        let region = '';
        
        if (parts.length === 3) {
            email = parts[1];
            date = parts[2];
        } else if (parts.length >= 4) {
            email = parts[1];
            acv = parts[2].replace(/[^0-9.-]/g, '');
            date = parts[3];
            region = parts[4] || '';
        } else if (parts.length === 2) {
            email = parts[1];
        }

        const escapeCSV = (str) => `"${String(str).replace(/"/g, '""')}"`;

        if (name) {
          csvData += `${escapeCSV(name)},${escapeCSV(email)},${escapeCSV(acv)},${escapeCSV(date)},${escapeCSV(globalRegion || region)},${escapeCSV(globalCsm)}\n`;
        }
      });
    } else {
      const escapeCSV = (str) => `"${String(str).replace(/"/g, '""')}"`;
      const validRows = rows.filter(r => r.name.trim());
      validRows.forEach(r => {
        csvData += `${escapeCSV(r.name)},${escapeCSV(r.email)},${escapeCSV(r.contract_value || '')},${escapeCSV(r.license_end_date || '')},${escapeCSV(globalRegion || r.region || '')},${escapeCSV(globalCsm)}\n`;
      });
    }

    if (csvData === 'Client Name,Primary Email,ACV,Date of Expiry,Region,CSM ID\n') return;

    setLoading(true);
    try {
      const token = (typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null);
      const response = await fetch(`/api/clients/bulk/csv?duplicate_action=${duplicateAction}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'text/csv',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: csvData
      });

      if (response.ok) {
        await refreshAll();
        onClose();
        setRows([{ id: 1, name: '', email: '', contract_value: '', license_end_date: '', region: '' }]);
        setRawText('');
      } else {
        console.error('Failed to add clients');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className={`w-full max-w-3xl rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[85vh] ${isDark ? 'bg-surface-900 border border-surface-800' : 'bg-white border border-surface-200'}`}>

        
        {/* Header */}
        <div className={`flex items-center justify-between p-4 border-b ${isDark ? 'border-surface-800' : 'border-surface-200'}`}>
          <div>
            <h2 className={`text-lg font-bold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>Bulk Add Clients</h2>
            <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Enter multiple clients at once. Natural dates like "Aug 3, 2026" are supported.</p>
          </div>
          <button onClick={onClose} className={`p-2 rounded-lg transition-colors ${isDark ? 'hover:bg-surface-800 text-surface-400' : 'hover:bg-surface-100 text-surface-500'}`}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 bg-surface-500/10 p-1 rounded-lg w-fit">
              <button
                onClick={() => setMode('rows')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${mode === 'rows' ? (isDark ? 'bg-surface-700 text-white shadow-sm' : 'bg-white text-surface-900 shadow-sm') : (isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-500 hover:text-surface-700')}`}
              >
                Row Editor
              </button>
              <button
                onClick={() => setMode('raw')}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${mode === 'raw' ? (isDark ? 'bg-surface-700 text-white shadow-sm' : 'bg-white text-surface-900 shadow-sm') : (isDark ? 'text-surface-400 hover:text-surface-200' : 'text-surface-500 hover:text-surface-700')}`}
              >
                Paste from Spreadsheet
              </button>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto mt-3 sm:mt-0">
              <select
                value={globalRegion}
                onChange={(e) => { setGlobalRegion(e.target.value); setGlobalCsm(''); }}
                className={`px-3 py-1.5 rounded-lg border text-sm transition-colors outline-none cursor-pointer w-full sm:w-[160px] ${
                  isDark ? 'bg-surface-800 border-surface-700 text-surface-100 hover:border-surface-600' : 'bg-surface-50 border-surface-200 text-surface-900 hover:border-surface-300'
                }`}
              >
                <option value="">Bulk Set Region...</option>
                <option value="US">US</option>
                <option value="Canada">Canada</option>
                <option value="EU Region">EU Region</option>
                <option value="AMEA">AMEA</option>
              </select>

              <select
                value={globalCsm}
                onChange={(e) => setGlobalCsm(e.target.value)}
                className={`px-3 py-1.5 rounded-lg border text-sm transition-colors outline-none cursor-pointer w-full sm:w-[220px] ${
                  isDark ? 'bg-surface-800 border-surface-700 text-surface-100 hover:border-surface-600' : 'bg-surface-50 border-surface-200 text-surface-900 hover:border-surface-300'
                }`}
              >
                <option value="">Bulk Assign CSM...</option>
                {csms.filter(c => !globalRegion || c.region === globalRegion).map(csm => (
                  <option key={csm.id} value={csm.id}>
                    {csm.name} {csm.region ? `(${csm.region})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          
          <div className={`p-3 rounded-lg border text-sm ${isDark ? 'bg-surface-800/50 border-surface-700' : 'bg-surface-50 border-surface-200'} mb-4 flex items-center justify-between`}>
            <span className={isDark ? 'text-surface-300' : 'text-surface-700'}>If client already exists:</span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="radio" 
                  checked={duplicateAction === 'update'} 
                  onChange={() => setDuplicateAction('update')} 
                  className="accent-brand-500"
                />
                <span className={isDark ? 'text-surface-200' : 'text-surface-800'}>Update details</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="radio" 
                  checked={duplicateAction === 'duplicate'} 
                  onChange={() => setDuplicateAction('duplicate')}
                  className="accent-brand-500"
                />
                <span className={isDark ? 'text-surface-200' : 'text-surface-800'}>Keep duplicate</span>
              </label>
            </div>
          </div>

          {mode === 'raw' ? (
            <div className="h-[300px] flex flex-col">
              <label className={`block text-xs font-medium mb-2 ${isDark ? 'text-surface-300' : 'text-surface-700'}`}>
                Paste your data below. One client per line. <br/>
                Format: <span className="font-mono text-[10px] bg-surface-500/20 px-1 rounded">Name [TAB] Email [TAB] ACV [TAB] Date [TAB] Region</span>
              </label>
              <textarea
                value={rawText}
                onChange={e => setRawText(e.target.value)}
                placeholder="Acme Corp&#9;acme@corp.com&#9;10000&#9;Aug 3, 2026&#9;US and Canada&#10;Globex&#9;globex@test.com&#9;5000&#9;Sep 1, 2026&#9;EU"
                className={`flex-1 w-full p-3 rounded-lg border text-sm font-mono whitespace-pre transition-colors resize-none ${
                  isDark ? 'bg-surface-800 border-surface-700 text-surface-100 placeholder:text-surface-500' : 'bg-surface-50 border-surface-200 text-surface-900 placeholder:text-surface-400'
                }`}
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-12 gap-2 mb-2 px-2">
                <div className={`col-span-3 text-xs font-semibold uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Client Name</div>
                <div className={`col-span-3 text-xs font-semibold uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Email</div>
                <div className={`col-span-2 text-xs font-semibold uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>ACV ($)</div>
                <div className={`col-span-2 text-xs font-semibold uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Region</div>
                <div className={`col-span-2 text-xs font-semibold uppercase ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>Expiry</div>
              </div>
              
              {rows.map((row, index) => (
                <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-3">
                    <input
                      type="text"
                      placeholder="Acme Corp"
                      value={row.name}
                      onChange={(e) => updateRow(row.id, 'name', e.target.value)}
                      className={`w-full px-2 py-1.5 rounded-lg border text-sm transition-colors ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-100 placeholder:text-surface-500' : 'bg-surface-50 border-surface-200 text-surface-900 placeholder:text-surface-400'
                      }`}
                      autoFocus={index === rows.length - 1}
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      type="text"
                      placeholder="acme@corp.com"
                      value={row.email}
                      onChange={(e) => updateRow(row.id, 'email', e.target.value)}
                      className={`w-full px-2 py-1.5 rounded-lg border text-sm transition-colors ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-100 placeholder:text-surface-500' : 'bg-surface-50 border-surface-200 text-surface-900 placeholder:text-surface-400'
                      }`}
                    />
                  </div>
                  <div className="col-span-2">
                    <input
                      type="number"
                      placeholder="10000"
                      value={row.contract_value}
                      onChange={(e) => updateRow(row.id, 'contract_value', e.target.value)}
                      className={`w-full px-2 py-1.5 rounded-lg border text-sm transition-colors ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-100 placeholder:text-surface-500' : 'bg-surface-50 border-surface-200 text-surface-900 placeholder:text-surface-400'
                      }`}
                    />
                  </div>
                  <div className="col-span-2">
                    <select
                      value={row.region}
                      onChange={(e) => updateRow(row.id, 'region', e.target.value)}
                      className={`w-full px-2 py-1.5 rounded-lg border text-sm transition-colors appearance-none outline-none ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-100' : 'bg-surface-50 border-surface-200 text-surface-900'
                      }`}
                    >
                      <option value="">None</option>
                      <option value="US">US</option>
                <option value="Canada">Canada</option>
                      <option value="EU Region">EU Region</option>
                      <option value="AMEA">AMEA</option>
                    </select>
                  </div>
                  <div className="col-span-2 flex items-center gap-1">
                    <input
                      type="text"
                      placeholder="Aug 3, 2026"
                      value={row.license_end_date}
                      onChange={(e) => updateRow(row.id, 'license_end_date', e.target.value)}
                      className={`flex-1 w-full px-2 py-1.5 rounded-lg border text-sm transition-colors ${
                        isDark ? 'bg-surface-800 border-surface-700 text-surface-100 placeholder:text-surface-500' : 'bg-surface-50 border-surface-200 text-surface-900 placeholder:text-surface-400'
                      }`}
                    />
                    <button 
                      onClick={() => removeRow(row.id)}
                      disabled={rows.length === 1}
                      className={`p-1.5 rounded-md transition-colors ${
                        rows.length === 1 
                          ? 'opacity-30 cursor-not-allowed' 
                          : isDark ? 'text-surface-400 hover:text-danger hover:bg-surface-800' : 'text-surface-500 hover:text-danger hover:bg-surface-100'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              
              <button 
                onClick={addRow}
                className={`mt-2 flex items-center gap-1.5 text-sm font-medium px-2 py-1.5 rounded-lg transition-colors ${
                  isDark ? 'text-primary-400 hover:bg-primary-500/10' : 'text-primary-600 hover:bg-primary-50'
                }`}
              >
                <Plus className="w-4 h-4" />
                Add Row
              </button>
            </>
          )}
        </div>

        {/* Footer */}
        <div className={`p-4 border-t flex justify-end gap-3 ${isDark ? 'border-surface-800 bg-surface-900' : 'border-surface-200 bg-surface-50'}`}>
          <button
            onClick={onClose}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              isDark ? 'bg-surface-800 hover:bg-surface-700 text-surface-100' : 'bg-surface-200 hover:bg-surface-300 text-surface-900'
            }`}
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-primary-600 hover:bg-primary-700 text-white transition-colors flex items-center gap-2 disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Import Clients'}
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
}
