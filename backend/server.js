const express = require('express');
const cors = require('cors');
const { Client } = require('whatsapp-web.js');
const QRCode = require('qrcode');
const { Pool } = require('pg');
const { LocalAuth } = require('whatsapp-web.js');
require('dotenv').config();

const app = express();

app.use(cors({
  origin: 'https://bot-whatsapp-app.vercel.app',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

const PORT = 3001;

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_DATABASE,
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT,
  ssl: {
    rejectUnauthorized: false 
  }
});

pool.on('connect', () => {
  console.log('✅ Conectado ao PostgreSQL');
});

pool.on('error', (err) => {
  console.error('❌ Erro na pool PostgreSQL:', err);
});

// Criar tabelas
async function criarTabelas() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS advogados (
        id VARCHAR(50) PRIMARY KEY,
        nome VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        telefone VARCHAR(20) NOT NULL,
        senha VARCHAR(255) NOT NULL,
        status_bot VARCHAR(20) DEFAULT 'ativo',
        qr_code TEXT,
        data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS conversas (
        id SERIAL PRIMARY KEY,
        cliente_id VARCHAR(50) NOT NULL,
        advogado_id VARCHAR(50) NOT NULL,
        etapa_fluxo VARCHAR(100),
        dados JSONB,
        status VARCHAR(20) DEFAULT 'ativo',
        historico JSONB,
        data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (advogado_id) REFERENCES advogados(id)
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS configs (
        id SERIAL PRIMARY KEY,
        advogado_id VARCHAR(50) UNIQUE NOT NULL,
        status_bot VARCHAR(20) DEFAULT 'ativo',
        data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (advogado_id) REFERENCES advogados(id)
      );
    `);

    console.log('📊 Tabelas criadas/verificadas');
  } catch (err) {
    console.error('Erro ao criar tabelas:', err);
  }
}

criarTabelas();

const clients = {};

// Fluxo de perguntas
const fluxoPerguntas = {
  inicio: {
    mensagem: '👋 Olá! Bem-vindo(a) ao Escritório Farias Lima.\nVocê já é nosso cliente?\n1️⃣ Sim, já sou cliente\n2️⃣ Não, é meu primeiro contato\nDigite o número:',
    proximas: { '1': 'cliente_existente', '2': 'nova_area' }
  },
  cliente_existente: {
    mensagem: '✅ Perfeito! Vamos retomar seu caso em breve. Um advogado entrará em contato em poucos minutos.\n\nObrigado por escolher o Escritório Farias Lima! 🙏',
    proximas: {}
  },
  nova_area: {
    mensagem: '📋 Qual área do direito você procura?\n1️⃣ Salário Maternidade\n2️⃣ BPC para autista ou deficiente\n3️⃣ BPC para idoso acima de 65 anos\n4️⃣ Aposentadoria\n5️⃣ Divórcio, separação, guarda ou pensão alimentícia\n6️⃣ Criminal\n7️⃣ Trabalhista\n8️⃣ Outra área\nDigite o número:',
    proximas: {
      '1': 'salario_maternidade_info',
      '2': 'bpc_autista_info',
      '3': 'bpc_idoso_info',
      '4': 'aposentadoria_info',
      '5': 'divorcio_info',
      '6': 'criminal_info',
      '7': 'trabalhista_info',
      '8': 'outra_area_info'
    }
  },
  salario_maternidade_info: {
    mensagem: '🌸 Oi, tudo bem?\nVocê chegou ao atendimento especializado em Salário-Maternidade\nPra eu entender direitinho, me conta:\n\n1️⃣ Seu nome completo\n2️⃣ CPF e endereço\n3️⃣ Data do parto (ou previsão)\n4️⃣ Você trabalhava com carteira assinada, como MEI, autônoma ou contribuinte do INSS?\n5️⃣ Já pediu o salário-maternidade no INSS?\n\n🌷 Estou à disposição!',
    tipo: 'salario_maternidade',
    proximas: { 'resposta': 'coleta_dados_maternidade' }
  },
  bpc_autista_info: {
    mensagem: '♿ Entendi! Vamos cuidar dessa causa importante.\n\n1️⃣ Nome completo do beneficiário\n2️⃣ CPF e RG\n3️⃣ Data de nascimento\n4️⃣ Endereço completo\n5️⃣ Tem laudo médico?\n\n👨‍⚖️ Vou analisar seu caso!',
    tipo: 'bpc_autista',
    proximas: { 'resposta': 'coleta_dados_bpc' }
  },
  bpc_idoso_info: {
    mensagem: '👴 Tudo bem! Vamos ajudar seu familiar.\n\n1️⃣ Nome completo do idoso\n2️⃣ CPF e RG\n3️⃣ Data de nascimento\n4️⃣ Endereço completo\n5️⃣ Renda familiar aproximada\n\n📋 Analisarei o processo!',
    tipo: 'bpc_idoso',
    proximas: { 'resposta': 'coleta_dados_bpc' }
  },
  aposentadoria_info: {
    mensagem: '👨‍💼 Aposentadoria é nosso ponto forte!\n\n1️⃣ Seu nome\n2️⃣ CPF e RG\n3️⃣ Data de nascimento\n4️⃣ Número de NIS\n5️⃣ Qual tipo? (por idade, contribuição, especial)\n\n',
    tipo: 'aposentadoria',
    proximas: { 'resposta': 'coleta_dados_aposentadoria' }
  },
  divorcio_info: {
    mensagem: '⚖️ Entendo. Vamos resolver isso.\n\n1️⃣ Seu nome\n2️⃣ CPF e RG\n3️⃣ Nome do cônjuge\n4️⃣ Há bens ou filhos envolvidos?\n5️⃣ Quer divórcio consensual ou litigioso?\n',
    tipo: 'divorcio',
    proximas: { 'resposta': 'coleta_dados_geral' }
  },
  criminal_info: {
    mensagem: '⚖️ Estamos aqui para defender seus direitos.\n\n1️⃣ Seu nome\n2️⃣ CPF e RG\n3️⃣ O que aconteceu?\n4️⃣ Já tem processo aberto?\n5️⃣ Data dos fatos\n',
    tipo: 'criminal',
    proximas: { 'resposta': 'coleta_dados_geral' }
  },
  trabalhista_info: {
    mensagem: '💼 Direitos trabalhistas é nossa missão!\n\n1️⃣ Seu nome\n2️⃣ CPF e RG\n3️⃣ Qual empresa?\n4️⃣ Qual é o problema?\n5️⃣ Quanto tempo de empresa?\n',
    tipo: 'trabalhista',
    proximas: { 'resposta': 'coleta_dados_geral' }
  },
  outra_area_info: {
    mensagem: '❓ Tudo bem! Me passa os dados:\n\n1️⃣ Seu nome completo\n2️⃣ CPF e RG\n3️⃣ Endereço completo\n4️⃣ Qual é a sua dúvida ou problema?\n\n✉️ Analisarei em breve!',
    tipo: 'outra_area',
    proximas: { 'resposta': 'coleta_dados_geral' }
  },
  coleta_dados_maternidade: {
    mensagem: 'Perfeito! Seus dados foram recebidos. Um advogado entrará em contato em breve! 🙏',
    proximas: {}
  },
  coleta_dados_bpc: {
    mensagem: 'Ótimo! Vamos cuidar disso. Um especialista retornará em breve! 💪',
    proximas: {}
  },
  coleta_dados_aposentadoria: {
    mensagem: 'Seus dados foram anotados! Logo você terá uma resposta! 🎯',
    proximas: {}
  },
  coleta_dados_geral: {
    mensagem: 'Pronto! Seus dados foram salvos. Entraremos em contato em breve! 📞',
    proximas: {}
  }
};

function ehRespostaAdvogado(texto, historicoConversa) {
  const palavrasAdvogado = ['sim', 'ok', 'certo', 'entendi', 'vou', 'pode', 'deixa', 'manda'];
  const ehNumero = /^\d+$/.test(texto.trim());
  const estaEmFluxoBotCompleto = historicoConversa?.length > 5;
  return (!ehNumero && palavrasAdvogado.some(p => texto.toLowerCase().includes(p))) || estaEmFluxoBotCompleto;
}

async function criarClienteWhatsApp(advogadoId) {
  return new Promise((resolve, reject) => {
    const client = new Client({
      authStrategy: new LocalAuth({ clientId: advogadoId })
    });

    client.on('qr', async (qr) => {
      try {
        const qrImage = await QRCode.toDataURL(qr);
        await pool.query(
          'UPDATE advogados SET qr_code = $1 WHERE id = $2',
          [qrImage, advogadoId]
        );
        console.log(`📱 QR Code gerado para ${advogadoId}`);
      } catch (err) {
        console.error('Erro ao gerar QR:', err);
      }
    });

    client.on('ready', () => {
      console.log(`✅ Cliente WhatsApp pronto para ${advogadoId}`);
      resolve(client);
    });

    client.on('auth_failure', () => {
      console.error(`❌ Falha de autenticação para ${advogadoId}`);
      reject(new Error('Falha na autenticação'));
    });

    client.on('disconnected', () => {
      console.log(`⚠️ Cliente desconectado: ${advogadoId}`);
      if (clients[advogadoId]) {
        delete clients[advogadoId];
      }
    });

    client.on('message', async (message) => {
      await handleWhatsAppMessage(message, advogadoId);
    });

    client.initialize().catch(err => {
      console.error('Erro ao inicializar cliente:', err);
      reject(err);
    });
  });
}

async function handleWhatsAppMessage(message, advogadoId) {
  try {
    const configResult = await pool.query(
      'SELECT status_bot FROM configs WHERE advogado_id = $1',
      [advogadoId]
    );

    if (!configResult.rows.length || configResult.rows[0].status_bot !== 'ativo') return;

    const clienteId = message.from;
    const texto = message.body.trim();

    let conversaResult = await pool.query(
      'SELECT * FROM conversas WHERE cliente_id = $1 AND advogado_id = $2',
      [clienteId, advogadoId]
    );

    let conversa;
    if (conversaResult.rows.length === 0) {
      await pool.query(
        'INSERT INTO conversas (cliente_id, advogado_id, etapa_fluxo, dados, historico, status) VALUES ($1, $2, $3, $4, $5, $6)',
        [clienteId, advogadoId, 'inicio', '{}', '[]', 'ativo']
      );
      conversa = {
        cliente_id: clienteId,
        etapa_fluxo: 'inicio',
        dados: {},
        historico: []
      };
    } else {
      conversa = conversaResult.rows[0];
    }

    if (ehRespostaAdvogado(texto, conversa.historico)) {
      console.log(`⚠️ Advogado respondendo para ${clienteId}`);
      return;
    }

    const etapaAtual = fluxoPerguntas[conversa.etapa_fluxo];
    if (!etapaAtual) {
      await message.reply('Desculpe, houve um erro. Começando novamente...');
      await pool.query(
        'UPDATE conversas SET etapa_fluxo = $1 WHERE cliente_id = $2 AND advogado_id = $3',
        ['inicio', clienteId, advogadoId]
      );
      return;
    }

    const novoHistorico = [
      ...(conversa.historico || []),
      { tipo: 'usuario', texto, timestamp: new Date() }
    ];

    const proxima = etapaAtual.proximas[texto] || etapaAtual.proximas['resposta'];

    if (proxima) {
      const proximaEtapa = fluxoPerguntas[proxima];
      if (proximaEtapa) {
        await message.reply(proximaEtapa.mensagem);
        novoHistorico.push({
          tipo: 'bot',
          texto: proximaEtapa.mensagem,
          timestamp: new Date()
        });
      }

      await pool.query(
        'UPDATE conversas SET etapa_fluxo = $1, historico = $2 WHERE cliente_id = $3 AND advogado_id = $4',
        [proxima, JSON.stringify(novoHistorico), clienteId, advogadoId]
      );
    } else {
      await message.reply(etapaAtual.mensagem);
    }
  } catch (err) {
    console.error('Erro ao processar mensagem:', err);
  }
}

// ROTAS

app.post('/api/login', async (req, res) => {
  try {
    const { email, senha } = req.body;
    const result = await pool.query(
      'SELECT * FROM advogados WHERE email = $1 AND senha = $2',
      [email, senha]
    );

    if (result.rows.length > 0) {
      res.json({ sucesso: true, advogado: result.rows[0] });
    } else {
      res.json({ sucesso: false, erro: 'Email ou senha incorretos' });
    }
  } catch (err) {
    res.json({ sucesso: false, erro: err.message });
  }
});

app.post('/api/registro', async (req, res) => {
  try {
    const { nome, email, telefone, senha } = req.body;

    const emailCheck = await pool.query(
      'SELECT * FROM advogados WHERE email = $1',
      [email]
    );

    if (emailCheck.rows.length > 0) {
      return res.status(400).json({
        sucesso: false,
        erro: 'Email já cadastrado'
      });
    }

    const id = Date.now().toString();

    const result = await pool.query(
      'INSERT INTO advogados (id, nome, email, telefone, senha) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [id, nome, email, telefone, senha]
    );

    await pool.query(
      'INSERT INTO configs (advogado_id, status_bot) VALUES ($1, $2)',
      [id, 'ativo']
    );

    try {
      const client = await criarClienteWhatsApp(id);
      clients[id] = client;
    } catch (err) {
      console.error('Erro ao criar cliente:', err);
    }

    res.status(201).json({
      sucesso: true,
      mensagem: 'Cadastro realizado com sucesso!',
      advogado: result.rows[0]
    });
  } catch (err) {
    console.error('Erro no registro:', err);
    res.status(500).json({
      sucesso: false,
      erro: 'Erro ao realizar cadastro: ' + err.message
    });
  }
});

app.get('/api/qrcode/:advogadoId', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT qr_code FROM advogados WHERE id = $1',
      [req.params.advogadoId]
    );

    if (result.rows.length > 0) {
      res.json({ qrCode: result.rows[0].qr_code });
    } else {
      res.json({ qrCode: null });
    }
  } catch (err) {
    res.json({ qrCode: null, erro: err.message });
  }
});

app.post('/api/regen-qr/:advogadoId', async (req, res) => {
  try {
    if (clients[req.params.advogadoId]) {
      await clients[req.params.advogadoId].destroy();
      delete clients[req.params.advogadoId];
    }

    const novoClient = await criarClienteWhatsApp(req.params.advogadoId);
    clients[req.params.advogadoId] = novoClient;
    res.json({ sucesso: true, mensagem: 'QR Code regenerado' });
  } catch (err) {
    res.json({ sucesso: false, erro: err.message });
  }
});

app.post('/api/toggle-bot/:advogadoId', async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE configs SET status_bot = CASE WHEN status_bot = \'ativo\' THEN \'inativo\' ELSE \'ativo\' END WHERE advogado_id = $1 RETURNING status_bot',
      [req.params.advogadoId]
    );

    if (result.rows.length > 0) {
      const novoStatus = result.rows[0].status_bot;
      await pool.query(
        'UPDATE advogados SET status_bot = $1 WHERE id = $2',
        [novoStatus, req.params.advogadoId]
      );
      res.json({ sucesso: true, novoStatus });
    } else {
      res.json({ sucesso: false });
    }
  } catch (err) {
    res.json({ sucesso: false, erro: err.message });
  }
});

app.get('/api/leads/:advogadoId', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        c.cliente_id as id,
        c.dados,
        c.historico,
        c.status,
        c.data_criacao
      FROM conversas c
      WHERE c.advogado_id = $1
      ORDER BY c.data_criacao DESC`,
      [req.params.advogadoId]
    );

    const leads = result.rows.map(row => ({
      id: row.id,
      ...row.dados,
      historico: row.historico || [],
      status: row.status,
      data: row.data_criacao
    }));

    res.json({ leads });
  } catch (err) {
    console.error('Erro ao buscar leads:', err);
    res.json({ leads: [], erro: err.message });
  }
});

app.post('/api/enviar-mensagem', async (req, res) => {
  const { advogadoId, clienteId, mensagem } = req.body;
  try {
    const client = clients[advogadoId];
    if (client) {
      await client.sendMessage(clienteId, mensagem);
      res.json({ sucesso: true });
    } else {
      res.json({ sucesso: false, erro: 'Cliente não conectado' });
    }
  } catch (err) {
    res.json({ sucesso: false, erro: err.message });
  }
});

app.get('/api/export-csv/:advogadoId', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        cliente_id,
        dados,
        status,
        data_criacao
      FROM conversas
      WHERE advogado_id = $1`,
      [req.params.advogadoId]
    );

    let csv = 'Cliente,Dados,Status,Data\n';
    result.rows.forEach(row => {
      csv += `${row.cliente_id},"${JSON.stringify(row.dados)}",${row.status},${new Date(row.data_criacao).toLocaleDateString()}\n`;
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=leads.csv');
    res.send(csv);
  } catch (err) {
    console.error('Erro ao exportar CSV:', err);
    res.status(500).send('Erro ao gerar CSV');
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server rodando em http://localhost:${PORT}`);
  console.log(`📊 PostgreSQL conectado`);
});