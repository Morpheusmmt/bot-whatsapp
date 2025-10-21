import React, { useState, useEffect } from 'react';
import { Eye, EyeOff, LogOut, RefreshCw, Power, Download, User, X, Send, Menu, Home } from 'lucide-react';

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:3001/api';

export default function WhatsAppBotApp() {
  const [page, setPage] = useState('login');
  const [usuario, setUsuario] = useState(null);
  const [formLogin, setFormLogin] = useState({ email: '', senha: '' });
  const [formRegistro, setFormRegistro] = useState({ 
    nome: '', 
    email: '', 
    telefone: '', 
    senha: '', 
    confirmaSenha: '' 
  });
  const [showSenha, setShowSenha] = useState(false);
  const [mostrarRegistro, setMostrarRegistro] = useState(false);
  const [qrCode, setQrCode] = useState(null);
  const [leads, setLeads] = useState([]);
  const [statusBot, setStatusBot] = useState('ativo');
  const [areaDetalhes, setAreaDetalhes] = useState(null);
  const [mensagemDetalhes, setMensagemDetalhes] = useState('');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ novos: 0, total: 0, respondidos: 0 });
  const [filtroStatus, setFiltroStatus] = useState('todos');
  const [menuAberto, setMenuAberto] = useState(false);

  // Função para formatar telefone
  const formatarTelefone = (valor) => {
    const apenasNumeros = valor.replace(/\D/g, '');
    
    if (apenasNumeros.length <= 11) {
      if (apenasNumeros.length <= 2) {
        return apenasNumeros;
      } else if (apenasNumeros.length <= 7) {
        return `(${apenasNumeros.slice(0, 2)}) ${apenasNumeros.slice(2)}`;
      } else {
        return `(${apenasNumeros.slice(0, 2)}) ${apenasNumeros.slice(2, 7)}-${apenasNumeros.slice(7, 11)}`;
      }
    }
    
    return apenasNumeros.slice(0, 11);
  };

  const handleTelefoneChange = (e, isRegistro = false) => {
    const valor = e.target.value;
    const formatado = formatarTelefone(valor);
    
    if (isRegistro) {
      setFormRegistro({...formRegistro, telefone: formatado});
    } else {
      setUsuario({...usuario, telefone: formatado});
    }
  };

  // Carregar QR Code e Leads
  useEffect(() => {
    if (usuario) {
      carregarQRCode();
      carregarLeads();
      
      // Atualizar a cada 5 segundos
      const intervalo = setInterval(() => {
        carregarLeads();
        carregarQRCode();
      }, 5000);
      
      return () => clearInterval(intervalo);
    }
  }, [usuario]);

  // Atualizar estatísticas
  useEffect(() => {
    if (leads.length > 0) {
      const novos = leads.filter(l => l.status === 'ativo').length;
      const respondidos = leads.filter(l => l.status !== 'ativo').length;
      setStats({
        novos,
        total: leads.length,
        respondidos
      });
    }
  }, [leads]);

  const carregarQRCode = async () => {
    try {
      const res = await fetch(`${API_URL}/qrcode/${usuario.id}`);
      const data = await res.json();
      if (data.qrCode) {
        setQrCode(data.qrCode);
      }
    } catch (err) {
      console.error('Erro ao carregar QR Code:', err);
    }
  };

  const carregarLeads = async () => {
    try {
      const res = await fetch(`${API_URL}/leads/${usuario.id}`);
      const data = await res.json();
      setLeads(data.leads || []);
    } catch (err) {
      console.error('Erro ao carregar leads:', err);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formLogin)
      });
      const data = await res.json();
      
      if (data.sucesso) {
        setUsuario(data.advogado);
        setStatusBot(data.advogado.statusBot);
        setPage('dashboard');
        setFormLogin({ email: '', senha: '' });
      } else {
        alert('❌ ' + data.erro);
      }
    } catch (err) {
      alert('❌ Erro ao conectar: ' + err.message);
    }
    
    setLoading(false);
  };

  const handleRegistro = async (e) => {
    e.preventDefault();
    
    if (formRegistro.senha !== formRegistro.confirmaSenha) {
      alert('❌ Senhas não conferem!');
      return;
    }

    if (formRegistro.senha.length < 6) {
      alert('❌ Senha deve ter no mínimo 6 caracteres!');
      return;
    }

    setLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/registro`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formRegistro)
      });
      const data = await res.json();
      
      if (data.sucesso) {
        alert('✅ Cadastro realizado com sucesso! Faça login agora.');
        setMostrarRegistro(false);
        setFormRegistro({ nome: '', email: '', telefone: '', senha: '', confirmaSenha: '' });
      } else {
        alert('❌ ' + data.erro);
      }
    } catch (err) {
      alert('❌ Erro ao registrar: ' + err.message);
    }
    
    setLoading(false);
  };

  const reconectarQRCode = async () => {
    setLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/regen-qr/${usuario.id}`, { 
        method: 'POST' 
      });
      const data = await res.json();
      
      if (data.sucesso) {
        alert('✅ QR Code regenerado! Escaneie novamente.');
        setTimeout(carregarQRCode, 1000);
      } else {
        alert('❌ Erro: ' + data.erro);
      }
    } catch (err) {
      alert('❌ Erro: ' + err.message);
    }
    
    setLoading(false);
  };

  const toggleStatusBot = async () => {
    setLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/toggle-bot/${usuario.id}`, { 
        method: 'POST' 
      });
      const data = await res.json();
      
      if (data.sucesso) {
        setStatusBot(data.novoStatus);
        setUsuario({ ...usuario, statusBot: data.novoStatus });
        alert(data.novoStatus === 'ativo' ? '✅ Bot ativado!' : '⏸️ Bot pausado!');
      }
    } catch (err) {
      alert('❌ Erro: ' + err.message);
    }
    
    setLoading(false);
  };

  const enviarMensagem = async () => {
    if (!mensagemDetalhes.trim()) {
      alert('❌ Digite uma mensagem!');
      return;
    }

    setLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/enviar-mensagem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          advogadoId: usuario.id,
          clienteId: areaDetalhes.id,
          mensagem: mensagemDetalhes
        })
      });
      const data = await res.json();
      
      if (data.sucesso) {
        setMensagemDetalhes('');
        alert('✅ Mensagem enviada com sucesso!');
        setAreaDetalhes(null);
        carregarLeads();
      } else {
        alert('❌ Erro: ' + data.erro);
      }
    } catch (err) {
      alert('❌ Erro ao enviar: ' + err.message);
    }
    
    setLoading(false);
  };

  const exportarCSV = async () => {
    try {
      const res = await fetch(`${API_URL}/export-csv/${usuario.id}`);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leads_${usuario.nome}_${new Date().getTime()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      alert('✅ Arquivo exportado com sucesso!');
    } catch (err) {
      alert('❌ Erro ao exportar: ' + err.message);
    }
  };

  const handleLogout = () => {
    setUsuario(null);
    setPage('login');
    setFormLogin({ email: '', senha: '' });
    setMenuAberto(false);
  };

  // ============= PÁGINA LOGIN =============
  if (page === 'login' && !usuario) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-600 via-blue-600 to-cyan-500 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="text-center mb-8">
              <div className="text-6xl mb-4 animate-bounce">💬</div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
                Bot WhatsApp
              </h1>
              <p className="text-gray-600 text-sm mt-2 font-semibold">Escritório Farias Lima</p>
              <p className="text-gray-500 text-xs mt-1">Atendimento Automático Inteligente</p>
            </div>

            {!mostrarRegistro ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Email</label>
                  <input
                    type="email"
                    required
                    value={formLogin.email}
                    onChange={(e) => setFormLogin({...formLogin, email: e.target.value})}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition outline-none"
                    placeholder="seu@email.com"
                    disabled={loading}
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Senha</label>
                  <div className="relative">
                    <input
                      type={showSenha ? "text" : "password"}
                      required
                      value={formLogin.senha}
                      onChange={(e) => setFormLogin({...formLogin, senha: e.target.value})}
                      className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:ring-2 focus:ring-purple-200 transition outline-none"
                      placeholder="••••••••"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSenha(!showSenha)}
                      className="absolute right-3 top-3 text-gray-500 hover:text-gray-700"
                    >
                      {showSenha ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold py-3 px-4 rounded-lg transition disabled:opacity-50 shadow-lg"
                >
                  {loading ? '⏳ Conectando...' : '🔓 Entrar'}
                </button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-gray-300"></div>
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="px-2 bg-white text-gray-500">ou</span>
                  </div>
                </div>

                <p className="text-center text-sm text-gray-600">
                  Não tem conta?{' '}
                  <button
                    type="button"
                    onClick={() => setMostrarRegistro(true)}
                    className="text-purple-600 hover:text-purple-700 font-bold"
                  >
                    Cadastre-se aqui
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleRegistro} className="space-y-3 max-h-96 overflow-y-auto">
                <h2 className="text-2xl font-bold text-gray-800 mb-4">Criar Conta</h2>

                <input
                  type="text"
                  required
                  value={formRegistro.nome}
                  onChange={(e) => setFormRegistro({...formRegistro, nome: e.target.value})}
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 outline-none"
                  placeholder="Nome completo"
                  disabled={loading}
                />

                <input
                  type="email"
                  required
                  value={formRegistro.email}
                  onChange={(e) => setFormRegistro({...formRegistro, email: e.target.value})}
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 outline-none"
                  placeholder="Email"
                  disabled={loading}
                />

                <input
                  type="tel"
                  required
                  value={formRegistro.telefone}
                  onChange={(e) => setFormRegistro({...formRegistro, telefone: e.target.value})}
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 outline-none"
                  placeholder="Telefone com WhatsApp"
                  disabled={loading}
                />
                <input
                  type={showSenha ? "text" : "password"}
                  required
                  value={formRegistro.senha}
                  onChange={(e) => setFormRegistro({...formRegistro, senha: e.target.value})}
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 outline-none"
                  placeholder="Senha (mín. 6 caracteres)"
                  disabled={loading}
                />

                <input
                  type={showSenha ? "text" : "password"}
                  required
                  value={formRegistro.confirmaSenha}
                  onChange={(e) => setFormRegistro({...formRegistro, confirmaSenha: e.target.value})}
                  className="w-full px-4 py-2 border-2 border-gray-300 rounded-lg focus:border-purple-500 outline-none"
                  placeholder="Confirmar senha"
                  disabled={loading}
                />

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition disabled:opacity-50"
                  >
                    {loading ? '⏳ Registrando...' : '✅ Cadastrar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMostrarRegistro(false);
                      setFormRegistro({ nome: '', email: '', telefone: '', senha: '', confirmaSenha: '' });
                    }}
                    className="flex-1 text-gray-700 border-2 border-gray-300 font-semibold rounded-lg py-2"
                  >
                    Voltar
                  </button>
                </div>
              </form>
            )}
          </div>

          <p className="text-center text-white text-xs mt-6 opacity-75">
            © 2025 Bot WhatsApp - Escritório Farias Lima
          </p>
        </div>
      </div>
    );
  }

  // ============= DASHBOARD =============
  if (usuario && page === 'dashboard') {
    const leadsFiltrados = leads.filter(lead => {
      if (filtroStatus === 'todos') return true;
      if (filtroStatus === 'novos') return lead.status === 'ativo';
      if (filtroStatus === 'respondidos') return lead.status !== 'ativo';
      return true;
    });

    return (
      <div className="min-h-screen bg-gray-50">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-purple-600 to-blue-600 text-white sticky top-0 z-40 shadow-lg">
          <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="text-3xl">💬</div>
              <div>
                <h1 className="text-2xl font-bold">Bot WhatsApp</h1>
                <p className="text-sm opacity-90">Olá, {usuario.nome}</p>
              </div>
            </div>

            <div className="hidden md:flex gap-3 items-center">
              {statusBot === 'ativo' ? (
                <span className="px-4 py-2 bg-green-500 rounded-full text-sm font-semibold flex items-center gap-2">
                  <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                  ✅ Ativo
                </span>
              ) : (
                <span className="px-4 py-2 bg-red-500 rounded-full text-sm font-semibold">
                  ⏸️ Pausado
                </span>
              )}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg transition font-semibold"
              >
                <LogOut size={18} />
                Sair
              </button>
            </div>

            <button
              onClick={() => setMenuAberto(!menuAberto)}
              className="md:hidden text-white"
            >
              <Menu size={24} />
            </button>
          </div>

          {/* MENU MOBILE */}
          {menuAberto && (
            <div className="md:hidden bg-purple-700 p-4 space-y-2">
              <p className="text-sm font-semibold mb-3">Status: {statusBot === 'ativo' ? '✅ Ativo' : '⏸️ Pausado'}</p>
              <button
                onClick={toggleStatusBot}
                disabled={loading}
                className={`w-full px-4 py-2 rounded-lg font-semibold text-white mb-2 ${
                  statusBot === 'ativo'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-green-600 hover:bg-green-700'
                }`}
              >
                {statusBot === 'ativo' ? 'Pausar Bot' : 'Ativar Bot'}
              </button>
              <button
                onClick={handleLogout}
                className="w-full flex items-center gap-2 bg-red-600 hover:bg-red-700 px-4 py-2 rounded-lg font-semibold"
              >
                <LogOut size={18} />
                Sair
              </button>
            </div>
          )}
        </div>

        <div className="max-w-7xl mx-auto p-4 md:p-6 space-y-6">
          {/* QR CODE E STATS */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* QR CODE */}
            <div className="bg-white rounded-xl shadow-md p-6 flex flex-col items-center">
              <h2 className="text-lg font-bold text-gray-800 mb-4">📱 QR Code WhatsApp</h2>
              {qrCode ? (
                <img src={qrCode} alt="QR Code" className="w-40 h-40 border-4 border-purple-200 rounded-lg mb-4" />
              ) : (
                <div className="w-40 h-40 border-4 border-purple-200 rounded-lg mb-4 flex items-center justify-center bg-gray-100">
                  <p className="text-gray-500 text-sm text-center">Carregando...</p>
                </div>
              )}
              <p className="text-sm text-gray-600 text-center mb-4">Escaneie com WhatsApp</p>
              <button
                onClick={reconectarQRCode}
                disabled={loading}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold disabled:opacity-50 w-full justify-center"
              >
                <RefreshCw size={18} />
                Regenerar
              </button>
            </div>

            {/* STATS */}
            <div className="bg-white rounded-xl shadow-md p-6 md:col-span-1 lg:col-span-2">
              <h2 className="text-lg font-bold text-gray-800 mb-4">📊 Estatísticas</h2>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-gradient-to-br from-purple-400 to-purple-600 rounded-lg p-4 text-white">
                  <p className="text-xs opacity-90">Novos Leads</p>
                  <p className="text-3xl font-bold">{stats.novos}</p>
                </div>
                <div className="bg-gradient-to-br from-green-400 to-green-600 rounded-lg p-4 text-white">
                  <p className="text-xs opacity-90">Total</p>
                  <p className="text-3xl font-bold">{stats.total}</p>
                </div>
                <div className="bg-gradient-to-br from-blue-400 to-blue-600 rounded-lg p-4 text-white">
                  <p className="text-xs opacity-90">Respondidos</p>
                  <p className="text-3xl font-bold">{stats.respondidos}</p>
                </div>
              </div>
            </div>
          </div>

          {/* CONTROLE BOT */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <h2 className="text-lg font-bold text-gray-800 mb-4">⚙️ Controle do Bot</h2>
            <div className="flex gap-4 items-center flex-wrap">
              <button
                onClick={toggleStatusBot}
                disabled={loading}
                className={`flex items-center gap-2 px-6 py-3 rounded-lg font-semibold text-white disabled:opacity-50 transition ${
                  statusBot === 'ativo'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-green-600 hover:bg-green-700'
                }`}
              >
                <Power size={20} />
                {statusBot === 'ativo' ? 'Pausar Bot' : 'Ativar Bot'}
              </button>
              <p className="text-gray-700">
                {statusBot === 'ativo'
                  ? '✅ Bot está respondendo mensagens automaticamente'
                  : '⏸️ Bot pausado. Clique para ativar'}
              </p>
            </div>
          </div>

          {/* LEADS */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex justify-between items-center mb-6 flex-wrap gap-4">
              <h2 className="text-lg font-bold text-gray-800">📋 Leads Recebidos</h2>
              <div className="flex gap-2 flex-wrap">
                <button
                  onClick={exportarCSV}
                  disabled={loading || leads.length === 0}
                  className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-sm disabled:opacity-50"
                >
                  <Download size={16} />
                  Exportar CSV
                </button>
              </div>
            </div>

            {/* FILTROS */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
              {['todos', 'novos', 'respondidos'].map(filtro => (
                <button
                  key={filtro}
                  onClick={() => setFiltroStatus(filtro)}
                  className={`px-4 py-2 rounded-lg font-semibold whitespace-nowrap transition ${
                    filtroStatus === filtro
                      ? 'bg-purple-600 text-white'
                      : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                  }`}
                >
                  {filtro === 'todos' && '📋 Todos'}
                  {filtro === 'novos' && '🆕 Novos'}
                  {filtro === 'respondidos' && '✅ Respondidos'}
                </button>
              ))}
            </div>

            {/* TABELA */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-100 border-b-2">
                    <th className="px-4 py-3 text-left font-semibold text-gray-700">Cliente ID</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-700 hidden md:table-cell">Última Mensagem</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-700">Status</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-700">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {leadsFiltrados.length > 0 ? (
                    leadsFiltrados.map(lead => (
                      <tr key={lead.id} className="border-b hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-800 font-mono text-xs">{lead.id.substring(0, 15)}...</td>
                        <td className="px-4 py-3 text-gray-600 text-xs hidden md:table-cell max-w-xs truncate">
                          {lead.dados?.resposta ? lead.dados.resposta.substring(0, 40) + '...' : 'Sem mensagens'}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-3 py-1 rounded-full text-xs font-semibold text-white ${
                            lead.status === 'ativo' ? 'bg-yellow-500' : 'bg-green-500'
                          }`}>
                            {lead.status === 'ativo' ? '🆕 Novo' : '✅ Respondido'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setAreaDetalhes(lead)}
                            className="text-white bg-blue-600 hover:bg-blue-700 px-3 py-1 rounded text-xs font-semibold"
                          >
                            Ver
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="4" className="px-4 py-8 text-center text-gray-600">
                        {leads.length === 0 ? '📭 Nenhum lead recebido ainda. Escaneie o QR Code!' : '❌ Nenhum lead neste filtro'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* DADOS DA CONTA */}
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex items-center gap-2 mb-6">
              <User size={24} className="text-purple-600" />
              <h2 className="text-lg font-bold text-gray-800">👤 Informações da Conta</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-6 rounded-lg">
                <h3 className="font-bold text-gray-800 mb-4">📋 Dados do Advogado</h3>
                <div className="space-y-3 text-sm">
                  <p><span className="font-semibold text-gray-700">Nome:</span> <span className="text-gray-800">{usuario.nome}</span></p>
                  <p><span className="font-semibold text-gray-700">Email:</span> <span className="text-gray-800">{usuario.email}</span></p>
                  <p><span className="font-semibold text-gray-700">Telefone:</span> <span className="text-gray-800">{usuario.telefone}</span></p>
                  <p><span className="font-semibold text-gray-700">Cadastro:</span> <span className="text-gray-800">{usuario.dataCriacao}</span></p>
                </div>
              </div>

              <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-6 rounded-lg">
                <h3 className="font-bold text-gray-800 mb-4">🤖 Resumo do Bot</h3>
                <div className="space-y-3 text-sm">
                  <p><span className="font-semibold text-gray-700">Status:</span> 
                    <span className={statusBot === 'ativo' ? 'text-green-600 font-bold' : 'text-red-600 font-bold'}>
                      {' '}{statusBot === 'ativo' ? '✅ Ativo' : '⏸️ Pausado'}
                    </span>
                  </p>
                  <p><span className="font-semibold text-gray-700">Total de Leads:</span> <span className="text-gray-800 font-bold">{stats.total}</span></p>
                  <p><span className="font-semibold text-gray-700">Leads Novos:</span> <span className="text-yellow-600 font-bold">{stats.novos}</span></p>
                  <p><span className="font-semibold text-gray-700">ID Advogado:</span> <code className="text-xs bg-gray-300 px-2 py-1 rounded">{usuario.id.substring(0, 8)}</code></p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* MODAL RESPONDER CLIENTE */}
        {areaDetalhes && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[80vh] overflow-y-auto p-6 md:p-8">
              {/* HEADER MODAL */}
              <div className="flex justify-between items-center mb-6 pb-4 border-b-2">
                <div>
                  <h2 className="text-2xl font-bold text-gray-800">💬 Responder ao Cliente</h2>
                  <p className="text-sm text-gray-600">ID: <code className="bg-gray-100 px-2 py-1 rounded">{areaDetalhes.id.substring(0, 20)}</code></p>
                </div>
                <button
                  onClick={() => setAreaDetalhes(null)}
                  className="text-gray-500 hover:text-gray-700 transition"
                >
                  <X size={28} />
                </button>
              </div>

              <div className="space-y-6">
                {/* HISTÓRICO */}
                <div>
                  <h3 className="text-sm font-bold text-gray-700 mb-3">📱 Histórico de Conversa</h3>
                  <div className="bg-gray-50 p-4 rounded-lg max-h-48 overflow-y-auto space-y-3 border-2 border-gray-200">
                    {areaDetalhes.historico && areaDetalhes.historico.length > 0 ? (
                      areaDetalhes.historico.map((msg, idx) => (
                        <div key={idx} className={`p-3 rounded-lg ${msg.tipo === 'usuario' ? 'bg-blue-100 ml-4' : 'bg-gray-200 mr-4'}`}>
                          <p className={`text-xs font-bold mb-1 ${msg.tipo === 'usuario' ? 'text-blue-700' : 'text-gray-700'}`}>
                            {msg.tipo === 'usuario' ? '👤 Cliente' : '🤖 Bot'}
                          </p>
                          <p className="text-sm text-gray-800">{msg.texto}</p>
                          <p className="text-xs text-gray-600 mt-1 opacity-70">
                            {new Date(msg.timestamp).toLocaleTimeString('pt-BR')}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-gray-500 text-sm">📭 Nenhuma mensagem no histórico</p>
                    )}
                  </div>
                </div>

                {/* DADOS COLETADOS */}
                {areaDetalhes.dados && Object.keys(areaDetalhes.dados).length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-gray-700 mb-3">📋 Dados Coletados</h3>
                    <div className="bg-yellow-50 p-4 rounded-lg border-2 border-yellow-200">
                      <div className="space-y-2 text-sm">
                        {Object.entries(areaDetalhes.dados).map(([chave, valor]) => (
                          <p key={chave} className="text-gray-800">
                            <span className="font-semibold text-gray-700">
                              {chave.replace(/([A-Z])/g, ' $1').trim()}:
                            </span>{' '}
                            <span>{valor || '(vazio)'}</span>
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* FORMULÁRIO RESPOSTA */}
                <div>
                  <h3 className="text-sm font-bold text-gray-700 mb-3">✍️ Sua Resposta</h3>
                  <textarea
                    value={mensagemDetalhes}
                    onChange={(e) => setMensagemDetalhes(e.target.value)}
                    className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg focus:border-purple-500 focus:ring-2 focus:ring-purple-200 outline-none resize-none"
                    rows="5"
                    placeholder="Digite sua resposta ao cliente aqui..."
                  />
                  <p className="text-xs text-gray-600 mt-2">
                    💡 Dica: Seja claro, conciso e profissional na resposta.
                  </p>
                </div>

                {/* BOTÕES AÇÃO */}
                <div className="flex gap-3 pt-4 border-t-2">
                  <button
                    onClick={enviarMensagem}
                    disabled={loading || !mensagemDetalhes.trim()}
                    className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white px-4 py-3 rounded-lg font-bold transition disabled:opacity-50 shadow-lg"
                  >
                    <Send size={20} />
                    {loading ? '⏳ Enviando...' : '📤 Enviar Resposta'}
                  </button>
                  <button
                    onClick={() => setAreaDetalhes(null)}
                    className="flex-1 bg-gray-300 hover:bg-gray-400 text-gray-800 px-4 py-3 rounded-lg font-bold transition"
                  >
                    ❌ Fechar
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
}