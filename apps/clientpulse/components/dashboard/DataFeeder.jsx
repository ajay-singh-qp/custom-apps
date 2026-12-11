'use client';
import React, { useState } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { Upload, FileText, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '../ui/Button';

export function DataFeeder() {
  const { isDark } = useTheme();
  
  const [clientFile, setClientFile] = useState(null);
  
  const [clientStatus, setClientStatus] = useState({ loading: false, message: '', type: '' });

  const handleFileUpload = async (file, endpoint, setStatus) => {
    if (!file) return;
    setStatus({ loading: true, message: 'Parsing and uploading...', type: 'info' });
    
    try {
      const text = await file.text();
      
      const response = await fetch(`/api/clients/bulk/${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/csv'
        },
        body: text
      });
      
      const data = await response.json();
      
      if (!response.ok) throw new Error(data.detail || 'Upload failed');
      
      setStatus({ 
        loading: false, 
        message: `Success! Processed ${data.count || 'all'} records.`, 
        type: 'success' 
      });
    } catch (err) {
      setStatus({ 
        loading: false, 
        message: err.message, 
        type: 'error' 
      });
    }
  };

  const StatusMessage = ({ status }) => {
    if (!status.message) return null;
    return (
      <div className={`mt-4 p-3 rounded-lg flex items-center gap-2 text-sm
        ${status.type === 'error' ? 'bg-red-500/10 text-red-500' : ''}
        ${status.type === 'success' ? 'bg-green-500/10 text-green-500' : ''}
        ${status.type === 'info' ? 'bg-blue-500/10 text-blue-500' : ''}
      `}>
        {status.type === 'error' && <AlertCircle className="w-4 h-4" />}
        {status.type === 'success' && <CheckCircle className="w-4 h-4" />}
        {status.message}
      </div>
    );
  };

  return (
    <div className="p-8 max-w-lg mx-auto">
      <div className="mb-8">
        <h1 className={`text-2xl font-bold mb-2 ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>
          Data Feeder
        </h1>
        <p className={`text-sm ${isDark ? 'text-surface-400' : 'text-surface-500'}`}>
          Upload bulk data to update client history.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6">
        
        {/* Bulk Client Update */}
        <div className={`p-6 rounded-xl border ${isDark ? 'bg-surface-800/30 border-surface-800' : 'bg-surface-50 border-surface-200'}`}>
          <div className="flex items-center gap-3 mb-4">
            <div className={`p-2 rounded-lg ${isDark ? 'bg-primary-500/20 text-primary-400' : 'bg-primary-100 text-primary-600'}`}>
              <Upload className="w-5 h-5" />
            </div>
            <h2 className={`font-semibold ${isDark ? 'text-surface-100' : 'text-surface-900'}`}>Bulk Client Update</h2>
          </div>
          
          <div className={`mb-4 text-xs p-3 rounded bg-black/5 ${isDark ? 'text-surface-300' : 'text-surface-600'}`}>
            Expected CSV Columns:<br/>
            <code className="font-mono mt-1 block">Client Name, Primary Email, ACV, Date of Expiry</code>
          </div>

          <input 
            type="file" 
            accept=".csv" 
            className="hidden" 
            id="client-upload"
            onChange={(e) => setClientFile(e.target.files[0])}
          />
          
          <div className="flex flex-col gap-3">
            <label 
              htmlFor="client-upload"
              className={`flex items-center justify-center p-4 border-2 border-dashed rounded-xl cursor-pointer transition-colors
                ${isDark ? 'border-surface-700 hover:bg-surface-800' : 'border-surface-300 hover:bg-surface-100'}
              `}
            >
              <div className="flex items-center gap-2 text-sm font-medium">
                <FileText className="w-4 h-4" />
                {clientFile ? clientFile.name : 'Select CSV File'}
              </div>
            </label>

            <Button 
              disabled={!clientFile || clientStatus.loading}
              loading={clientStatus.loading}
              onClick={() => handleFileUpload(clientFile, 'csv', setClientStatus)}
            >
              Upload Clients
            </Button>
            
            <StatusMessage status={clientStatus} />
          </div>
        </div>

      </div>
    </div>
  );
}
