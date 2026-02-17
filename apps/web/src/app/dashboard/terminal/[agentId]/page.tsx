'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { DashboardLayout } from '@/components/layout/dashboard-layout';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { WebLinksAddon } from 'xterm-addon-web-links';
import 'xterm/css/xterm.css';

export default function TerminalPage() {
  const { agentId } = useParams();
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(true);
  const [error, setError] = useState('');
  const inputBufferRef = useRef('');

  useEffect(() => {
    if (!terminalRef.current) return;

    // Initialize xterm
    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: '"JetBrains Mono", "Fira Code", monospace',
      theme: {
        background: '#0c0c0c',
        foreground: '#cccccc',
        cursor: '#cccccc',
        selectionBackground: '#264f78',
        black: '#0c0c0c',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
      },
      scrollback: 10000,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.loadAddon(new WebLinksAddon());

    term.open(terminalRef.current);
    fitAddon.fit();

    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Connect to WebSocket
    const token = localStorage.getItem('accessToken');
    const wsUrl = `${process.env.NEXT_PUBLIC_WS_URL?.replace('http', 'ws')}/ws/terminal/${agentId}?token=${token}`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      setIsConnecting(false);
      term.writeln('\r\n\x1b[32mConnected to AI Cloud OS\x1b[0m');
      term.writeln('\x1b[90mType commands or ask questions. Press Enter to execute.\x1b[0m\r\n');
      term.write('$ ');
    };

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      
      switch (message.type) {
        case 'system':
          if (message.data.processing) {
            term.writeln('\r\n\x1b[33mProcessing...\x1b[0m');
          }
          break;
        case 'output':
          term.writeln(message.data);
          break;
        case 'result':
          if (message.data.success) {
            term.writeln('\x1b[32m✓\x1b[0m');
            if (message.data.output) {
              term.writeln(message.data.output);
            }
          } else {
            term.writeln('\x1b[31m✗ Error: ' + (message.data.error || 'Unknown error') + '\x1b[0m');
          }
          term.write('\r\n$ ');
          break;
        case 'error':
          term.writeln('\x1b[31mError: ' + message.data.message + '\x1b[0m');
          term.write('\r\n$ ');
          break;
        case 'ping':
          ws.send(JSON.stringify({ type: 'pong' }));
          break;
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      term.writeln('\r\n\x1b[31mDisconnected from server\x1b[0m');
    };

    ws.onerror = (err) => {
      setError('Connection error');
      setIsConnecting(false);
      term.writeln('\r\n\x1b[31mConnection error\x1b[0m');
    };

    // Handle input
    term.onData((data) => {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const code = data.charCodeAt(0);

      // Handle special keys
      if (code === 13) {
        // Enter
        const command = inputBufferRef.current.trim();
        if (command) {
          ws.send(JSON.stringify({
            type: 'input',
            data: command,
            commandType: 'shell'
          }));
        } else {
          term.write('\r\n$ ');
        }
        inputBufferRef.current = '';
      } else if (code === 127) {
        // Backspace
        if (inputBufferRef.current.length > 0) {
          inputBufferRef.current = inputBufferRef.current.slice(0, -1);
          term.write('\b \b');
        }
      } else if (code === 3) {
        // Ctrl+C
        inputBufferRef.current = '';
        term.write('^C\r\n$ ');
      } else if (code >= 32 && code < 127) {
        // Printable characters
        inputBufferRef.current += data;
        term.write(data);
      }
    });

    // Handle resize
    const handleResize = () => {
      fitAddon.fit();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ws.close();
      term.dispose();
    };
  }, [agentId]);

  return (
    <DashboardLayout>
      <div className="h-[calc(100vh-8rem)] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Terminal</h1>
            <p className="text-gray-400 text-sm">
              Agent: {agentId}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-sm ${
                isConnected ? 'text-green-500' : 'text-red-500'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected ? 'bg-green-500' : 'bg-red-500'
                }`}
              />
              {isConnected ? 'Connected' : isConnecting ? 'Connecting...' : 'Disconnected'}
            </span>
          </div>
        </div>

        {/* Terminal */}
        <div className="flex-1 bg-[#0c0c0c] rounded-xl overflow-hidden border border-gray-800">
          {error && (
            <div className="bg-red-500/10 border-b border-red-500/20 text-red-400 px-4 py-2">
              {error}
            </div>
          )}
          <div ref={terminalRef} className="h-full p-2" />
        </div>

        {/* Quick commands */}
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="text-gray-500 text-sm py-1">Quick commands:</span>
          {['ls', 'pwd', 'help', 'agent info', 'scan vuln example.com'].map((cmd) => (
            <button
              key={cmd}
              onClick={() => {
                if (xtermRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
                  inputBufferRef.current = cmd;
                  xtermRef.current.write(cmd);
                }
              }}
              className="text-xs bg-gray-800 hover:bg-gray-700 text-gray-300 px-2 py-1 rounded transition-colors"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
