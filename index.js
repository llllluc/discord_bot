require('dotenv').config();

const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionsBitField,
  StringSelectMenuBuilder,
  Events
} = require('discord.js');

const Groq = require('groq-sdk');

// fisiere
// ==========================
const DATA_FILE = path.join(__dirname, 'data.json');
const BLACKLIST_FILE = path.join(__dirname, 'datablacklist.json'); 
const KNOWLEDGE_FILE = path.join(__dirname, 'clan_knowledge.txt');  //pentru /ask
const RULES_FILE = path.join(__dirname, 'regulament.json'); 
const MEMBERS_FILE = path.join(__dirname, 'members.json'); 
const CLAN_ROBS_FILE = path.join(__dirname, 'clanrobs.json');

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return { requests: [] };
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    console.error('Error reading data file:', e);
    return { requests: [] };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function loadBlacklist() {
  try {
    if (!fs.existsSync(BLACKLIST_FILE)) return { entries: [] };
    return JSON.parse(fs.readFileSync(BLACKLIST_FILE, 'utf8'));
  } catch (e) {
    console.error('Error reading blacklist file:', e);
    return { entries: [] };
  }
}

function saveBlacklist(data) {
  fs.writeFileSync(BLACKLIST_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function loadKnowledge() {
  try {
    if (!fs.existsSync(KNOWLEDGE_FILE)) return '';
    return fs.readFileSync(KNOWLEDGE_FILE, 'utf8').trim();
  } catch (e) {
    console.error('Error reading knowledge file:', e);
    return '';
  }
}

function loadMembers() {
  try {
    if (!fs.existsSync(MEMBERS_FILE)) return { members: [] };
    const parsed = JSON.parse(fs.readFileSync(MEMBERS_FILE, 'utf8'));
    return {
      members: Array.isArray(parsed.members) ? parsed.members : []
    };
  } catch (e) {
    console.error('Error reading members file:', e);
    return { members: [] };
  }
}

function saveMembers(data) {
  fs.writeFileSync(MEMBERS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function loadClanRobs() {
  try {
    if (!fs.existsSync(CLAN_ROBS_FILE)) return { robs: [] };
    const parsed = JSON.parse(fs.readFileSync(CLAN_ROBS_FILE, 'utf8'));
    return {
      robs: Array.isArray(parsed.robs) ? parsed.robs : []
    };
  } catch (e) {
    console.error('Error reading clan robs file:', e);
    return { robs: [] };
  }
}

function saveClanRobs(data) {
  fs.writeFileSync(CLAN_ROBS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function ensureMembersFile() {
  if (!fs.existsSync(MEMBERS_FILE)) {
    saveMembers({ members: [] });
  }
}

function ensureClanRobsFile() {
  if (!fs.existsSync(CLAN_ROBS_FILE)) {
    saveClanRobs({ robs: [] });
  }
}
// ==========================

//Data si ora
// ==========================
function nextId() {
  return Date.now().toString();
}
// ==========================

//Split la DATE ["14", "03", "2026"]
// ==========================
function parseDateDDMMYYYY(s) {
  if (!s || typeof s !== 'string') return null;

  const parts = s.split('.');
  if (parts.length !== 3) return null;

  const [d, m, y] = parts.map(x => parseInt(x, 10));
  if (!d || !m || !y) return null;

  const date = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));

  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }

  return date;
}
// ==========================

//Validare url
// ==========================
function isValidHttpUrl(str) {
  if (!str || typeof str !== 'string') return false;

  try {
    const u = new URL(str);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
// ==========================

//Among Us
// ==========================
function isStaff(member) {
  if (!member) return false;

  if (member.permissions?.has?.(PermissionsBitField.Flags.ManageRoles)) {
    return true;
  }

  const staffRoleId = process.env.STAFF_ROLE_ID;
  if (staffRoleId && member.roles?.cache) {
    return member.roles.cache.has(staffRoleId);
  }

  return false;
}
// ==========================


//Sa nu mai considere ca sunt diferite:  Lucian si lucian
// ==========================
function normalizeMemberName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeRank(rank) {
  return String(rank || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}
// ==========================

//Mai putina munca, daca sterg un membru din members.json acesta este sters si din toate Clan Roburile.
// ==========================
function cleanupMemberFromClanRobs(memberId) {
  const robData = loadClanRobs();

  robData.robs = robData.robs
    .map(rob => ({
      ...rob,
      memberIds: Array.isArray(rob.memberIds)
        ? rob.memberIds.filter(id => id !== memberId)
        : []
    }))
    .filter(rob => Array.isArray(rob.memberIds) && rob.memberIds.length > 0);

  saveClanRobs(robData);
}
// ==========================


//Sortare alfabetica a membrilor
// ==========================
function getSortedMembers() {
  const data = loadMembers();
  return [...data.members].sort((a, b) =>
    String(a.name || '').localeCompare(String(b.name || ''), 'ro')
  );
}
// ==========================

//sa nu o fac de mai multe ori
// ==========================
function formatMemberLine(member) {
  return `${member.name} (${member.rank})`;
}
// ==========================

//Clan Rob
// ==========================
function buildClanRobMainComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('clanrob_add_members')
        .setLabel('Adaugă membri')
        .setStyle(ButtonStyle.Primary),

      new ButtonBuilder()
        .setCustomId('clanrob_show_selected')
        .setLabel('Vezi membri selectați')
        .setStyle(ButtonStyle.Secondary),

      new ButtonBuilder()
        .setCustomId('clanrob_save')
        .setLabel('Salvează Clan Rob')
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId('clanrob_cancel')
        .setLabel('Anulează')
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function buildClanRobFilteredComponents(filteredMembers) {
  const select = new StringSelectMenuBuilder()
    .setCustomId('clanrob_member_select')
    .setPlaceholder('Selectează membrii găsiți')
    .setMinValues(1)
    .setMaxValues(filteredMembers.length)
    .addOptions(
      filteredMembers.map(member => ({
        label: String(member.name || '').slice(0, 100),
        description: `Rank: ${String(member.rank || '-').slice(0, 93)}`,
        value: member.id
      }))
    );

  return [
    new ActionRowBuilder().addComponents(select),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('clanrob_add_members')
        .setLabel('Alt filtru / alt rank')
        .setStyle(ButtonStyle.Primary),

      new ButtonBuilder()
        .setCustomId('clanrob_show_selected')
        .setLabel('Vezi selectați')
        .setStyle(ButtonStyle.Secondary),

      new ButtonBuilder()
        .setCustomId('clanrob_save')
        .setLabel('Salvează Clan Rob')
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId('clanrob_cancel')
        .setLabel('Anulează')
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function buildClanRobSummaryText(draft) {
  const membersData = loadMembers();
  const selected = membersData.members
    .filter(m => draft.selectedIds.has(m.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'ro'));

  let text =
    `📌 Clan Rob în lucru\n` +
    `Data: **${draft.date}**\n` +
    `Membri selectați: **${selected.length}**\n`;

  if (!selected.length) {
    text += `\nNu ai selectat încă niciun membru.`;
    return text;
  }

  const lines = selected.map(m => `• ${formatMemberLine(m)}`);
  let full = `${text}\n${lines.join('\n')}`;

  if (full.length > 1900) {
    const limited = [];
    let currentLen = text.length + 1;

    for (const line of lines) {
      if (currentLen + line.length + 1 > 1850) break;
      limited.push(line);
      currentLen += line.length + 1;
    }

    full =
      `${text}\n${limited.join('\n')}\n` +
      `...și încă **${selected.length - limited.length}** membri.`;
  }

  return full;
}

function filterMembersByRankAndName(rankInput, nameInput) {
  const members = getSortedMembers();
  const rankNorm = normalizeRank(rankInput);
  const nameNorm = normalizeMemberName(nameInput || '');

  return members.filter(member => {
    const memberRank = normalizeRank(member.rank);
    const memberName = normalizeMemberName(member.name);

    const rankMatch = memberRank === rankNorm;
    const nameMatch = !nameNorm || memberName.includes(nameNorm);

    return rankMatch && nameMatch;
  });
}
// ==========================

//Anunturi + help pentru Vlad sa scrie cat mai frumos :)))
// ==========================
function normalizeAnnouncementText(text) {
  if (!text) return '';

  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitMessagePreserveLines(text, maxLength = 2000) {
  const normalized = normalizeAnnouncementText(text);
  if (!normalized) return [];

  if (normalized.length <= maxLength) return [normalized];

  const lines = normalized.split('\n');
  const chunks = [];
  let current = '';

  for (const line of lines) {
    const candidate = current ? `${current}\n${line}` : line;

    if (candidate.length <= maxLength) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current);
      current = '';
    }

    if (line.length <= maxLength) {
      current = line;
      continue;
    }

    let remaining = line;
    while (remaining.length > maxLength) {
      chunks.push(remaining.slice(0, maxLength));
      remaining = remaining.slice(maxLength);
    }
    current = remaining;
  }

  if (current) chunks.push(current);
  return chunks;
}
// ==========================


//Tentativa de Eai
// ==========================
function normalizeText(s) {
  return (s || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function buildClanPrompt(knowledge, userQuestion) {
  return `
Informații oficiale despre clanul Ultras South:
${knowledge}

Întrebarea membrului:
${userQuestion}
  `.trim();
}
// ==========================


//Regulament
// ==========================
function loadRules() {
  try {
    if (!fs.existsSync(RULES_FILE)) {
      return {
        panelMessageId: null,
        chapters: []
      };
    }

    const parsed = JSON.parse(fs.readFileSync(RULES_FILE, 'utf8'));

    return {
      panelMessageId: parsed.panelMessageId || null,
      chapters: Array.isArray(parsed.chapters) ? parsed.chapters : []
    };
  } catch (e) {
    console.error('Error reading rules file:', e);
    return {
      panelMessageId: null,
      chapters: []
    };
  }
}

function saveRules(data) {
  fs.writeFileSync(RULES_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function ensureRulesFile() {
  if (!fs.existsSync(RULES_FILE)) {
    saveRules({
      panelMessageId: null,
      chapters: []
    });
  }
}

function normalizeRuleText(text) {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
}

function sortChapters(chapters) {
  return [...chapters].sort((a, b) => {
    const ao = Number(a.order || 0);
    const bo = Number(b.order || 0);
    if (ao !== bo) return ao - bo;
    return String(a.title || '').localeCompare(String(b.title || ''));
  });
}

function getNextChapterOrder(chapters) {
  if (!chapters.length) return 1;
  return Math.max(...chapters.map(c => Number(c.order || 0))) + 1;
}

function buildRuleEmbed(chapter, index, total) {
  return new EmbedBuilder()
    .setTitle(`📘 ${chapter.title}`)
    .setDescription(chapter.content || 'Fără conținut.')
    .setColor(0x5865F2)
    .setFooter({
      text: `Capitol ${index}/${total}`
    });
}

async function getRulesChannel() {
  try {
    const channel = await client.channels.fetch(process.env.RULES_CHANNEL_ID);
    return channel || null;
  } catch {
    return null;
  }
}

async function publishRulesPanel() {
  const rulesChannel = await getRulesChannel();
  if (!rulesChannel) {
    throw new Error('RULES_CHANNEL_ID invalid sau canalul nu există.');
  }

  const rules = loadRules();

  const embed = new EmbedBuilder()
    .setTitle('📚 Regulament Clan')
    .setDescription('Apasă pe butonul de mai jos ca să citești regulamentul pe capitole.')
    .setColor(0x2ECC71);

  const button = new ButtonBuilder()
    .setCustomId('rules_read_button')
    .setLabel('Citește regulamentul')
    .setStyle(ButtonStyle.Primary);

  let msg = null;

  if (rules.panelMessageId) {
    try {
      msg = await rulesChannel.messages.fetch(rules.panelMessageId);
      await msg.edit({
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(button)]
      });
    } catch {
      msg = null;
    }
  }

  if (!msg) {
    msg = await rulesChannel.send({
      embeds: [embed],
      components: [new ActionRowBuilder().addComponents(button)]
    });

    rules.panelMessageId = msg.id;
    saveRules(rules);
  }

  return msg;
}

async function republishAllRules() {
  const rulesChannel = await getRulesChannel();
  if (!rulesChannel) {
    throw new Error('RULES_CHANNEL_ID invalid sau canalul nu există.');
  }

  const rules = loadRules();
  const chapters = sortChapters(rules.chapters);

  for (const chapter of chapters) {
    if (chapter.messageId) {
      try {
        const oldMsg = await rulesChannel.messages.fetch(chapter.messageId);
        await oldMsg.delete().catch(() => null);
      } catch {}
    }
  }

  rules.chapters = chapters.map(c => ({ ...c, messageId: null }));
  saveRules(rules);

  await publishRulesPanel();

  const freshRules = loadRules();
  const sorted = sortChapters(freshRules.chapters);

  for (let i = 0; i < sorted.length; i++) {
    const chapter = sorted[i];
    const embed = buildRuleEmbed(chapter, i + 1, sorted.length);

    const sent = await rulesChannel.send({
      embeds: [embed]
    });

    chapter.messageId = sent.id;
  }

  freshRules.chapters = sorted;
  saveRules(freshRules);
}

async function announceRulesUpdate(text) {
  const rulesChannel = await getRulesChannel();
  if (!rulesChannel) return;

  await rulesChannel.send({
    content: `@everyone\n📢 ${text}`,
    allowedMentions: { parse: ['everyone'] }
  });
}

function buildRulesSelect(chapters, customId, placeholder = 'Alege un capitol') {
  const sorted = sortChapters(chapters);

  return new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(placeholder)
    .addOptions(
      sorted.slice(0, 25).map(ch => ({
        label: String(ch.title || 'Fără titlu').slice(0, 100),
        value: ch.id,
        description: `Poziție: ${ch.order}`
      }))
    );
}

function buildAdminRulesPanel() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('rules_admin_create')
      .setLabel('Creează capitol')
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId('rules_admin_edit')
      .setLabel('Editează capitol')
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId('rules_admin_delete')
      .setLabel('Șterge capitol')
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId('rules_admin_publish')
      .setLabel('Republică regulamentul')
      .setStyle(ButtonStyle.Secondary),

    new ButtonBuilder()
      .setCustomId('rules_admin_panel')
      .setLabel('Postează panoul public')
      .setStyle(ButtonStyle.Secondary)
  );
}
// ==========================


//Config
// ==========================
const TOKEN = process.env.TOKEN;
const STAFF_CHANNEL_ID = process.env.STAFF_CHANNEL_ID || 'id_staff_channel'; //cum vrea el doar sa mearga
const BLACKLIST_CHANNEL_ID = process.env.BLACKLIST_CHANNEL_ID || STAFF_CHANNEL_ID;
const ANNOUNCEMENTS_CHANNEL_ID = process.env.ANNOUNCEMENTS_CHANNEL_ID;
const ASK_CHANNEL_ID = process.env.ASK_CHANNEL_ID;
const RULES_CHANNEL_ID = process.env.RULES_CHANNEL_ID;

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_MODEL = process.env.GROQ_MODEL;

if (!TOKEN) {
  console.error('ERROR: TOKEN not set. Add TOKEN to your .env file.');
  process.exit(1);
}

if (!ASK_CHANNEL_ID) {
  console.error('ERROR: ASK_CHANNEL_ID not set. Add ASK_CHANNEL_ID to your .env file.');
  process.exit(1);
}

if (!GROQ_API_KEY) {
  console.error('ERROR: GROQ_API_KEY not set. Add GROQ_API_KEY to your .env file.');
  process.exit(1);
}

if (!GROQ_MODEL) {
  console.error('ERROR: GROQ_MODEL not set. Add GROQ_MODEL to your .env file.');
  process.exit(1);
}

if (!ANNOUNCEMENTS_CHANNEL_ID) {
  console.error('ERROR: ANNOUNCEMENTS_CHANNEL_ID not set. Add ANNOUNCEMENTS_CHANNEL_ID to your .env file.');
  process.exit(1);
}

if (!RULES_CHANNEL_ID) {
  console.error('ERROR: RULES_CHANNEL_ID not set. Add RULES_CHANNEL_ID to your .env file.');
  process.exit(1);
}

const groq = new Groq({ apiKey: GROQ_API_KEY });

//Limita
const askCooldown = new Map();
const ASK_COOLDOWN_MS = 10_000;

//Sa ramana selectati membri pana la finalizare
const clanRobDrafts = new Map();

//It's alive!
// ==========================
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

client.once(Events.ClientReady, () => {
  console.log(`Bot online: ${client.user.tag}`);

  if (!fs.existsSync(DATA_FILE)) saveData({ requests: [] });
  if (!fs.existsSync(BLACKLIST_FILE)) saveBlacklist({ entries: [] });
  ensureRulesFile();
  ensureMembersFile();
  ensureClanRobsFile();

  if (!fs.existsSync(KNOWLEDGE_FILE)) {
    fs.writeFileSync(
      KNOWLEDGE_FILE,
      'Completează aici regulamentul și informațiile oficiale despre clanul Ultras South.',
      'utf8'
    );
    console.log('clan_knowledge.txt a fost creat automat.');
  }
});

//Interactiuni
// ==========================
client.on('interactionCreate', async (interaction) => {
  try {

    if (interaction.isChatInputCommand()) {
      // /inactivitate
      if (interaction.commandName === 'inactivitate') {
        const embed = new EmbedBuilder()
          .setTitle('📨 Cereri de Inactivitate')
          .setDescription('Trimite cererea ta folosind butonul de mai jos. Cererile vor ajunge doar la staff.')
          .setColor(0x5865F2);

        const button = new ButtonBuilder()
          .setCustomId('cerere_btn')
          .setLabel('Cerere de inactivitate')
          .setStyle(ButtonStyle.Primary);

        await interaction.reply({
          embeds: [embed],
          components: [new ActionRowBuilder().addComponents(button)]
        });
        return;
      }

      // /anunt
      if (interaction.commandName === 'anunt') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Alo, alo tovarasi!',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('announcement_modal')
          .setTitle('Postează anunț');

        const inputTitle = new TextInputBuilder()
          .setCustomId('announcement_title')
          .setLabel('Titlu')
          .setStyle(TextInputStyle.Short)
          .setMaxLength(150)
          .setRequired(true);

        const inputMessage = new TextInputBuilder()
          .setCustomId('announcement_message')
          .setLabel('Mesaj')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputTitle),
          new ActionRowBuilder().addComponents(inputMessage)
        );

        await interaction.showModal(modal);
        return;
      }

      // /ask
      if (interaction.commandName === 'ask') {
        if (interaction.channelId !== ASK_CHANNEL_ID) {
          await interaction.reply({
            content: `❌ Comanda **/ask** poate fi folosită doar în canalul <#${ASK_CHANNEL_ID}>.`,
            ephemeral: true
          });
          return;
        }

        const prompt = interaction.options.getString('prompt', true).trim();
        if (!prompt || prompt.length < 2) {
          await interaction.reply({
            content: 'Scrie o întrebare validă.',
            ephemeral: true
          });
          return;
        }

        const now = Date.now();
        const last = askCooldown.get(interaction.user.id) || 0; //asteapta frate
        const diff = now - last;

        if (diff < ASK_COOLDOWN_MS) {
          const sec = Math.ceil((ASK_COOLDOWN_MS - diff) / 1000);
          await interaction.reply({
            content: `⏳ Așteaptă ${sec}s înainte de alt **/ask**.`,
            ephemeral: true
          });
          return;
        }

        const knowledge = loadKnowledge();
        if (!knowledge) {
          await interaction.reply({
            content: '❌ Lipsește fișierul `clan_knowledge.txt`.',
            ephemeral: true
          });
          return;
        }

        askCooldown.set(interaction.user.id, now);
        await interaction.deferReply();

        try {
          const chatCompletion = await groq.chat.completions.create({
            model: GROQ_MODEL,
            messages: [
              {
                role: 'system',
                content: `
                Ești asistentul oficial al clanului Ultras South.

                Reguli obligatorii:
                - Răspunzi doar în limba română.
                - Răspunzi doar pe baza informațiilor primite despre clan.
                - Nu inventezi reguli, condiții, sancțiuni, premii, excepții sau rank-uri.
                - Dacă informația nu există în baza clanului, spui exact:
                "Nu găsesc informația asta în regulamentul clanului."
                - Fii clar, scurt, politicos și util.
                - Nu fi vulgar, sarcastic sau ironic.
                `.trim()
              },
              {
                role: 'user',
                content: buildClanPrompt(knowledge, prompt)
              }
            ],
            temperature: 0.2,
            max_tokens: 400
          });

          let answer =
            chatCompletion.choices?.[0]?.message?.content?.trim() ||
            'Nu găsesc informația asta în regulamentul clanului.';

          if (answer.length > 1900) {
            answer = answer.slice(0, 1900) + '…';
          }

          await interaction.editReply({
            content: `🤖 **Ultras South AI:**\n${answer}`
          });
        } catch (err) {
          console.error('Groq error:', err);
          await interaction.editReply({
            content: 'A apărut o eroare la AI. Verifică cheia Groq și modelul din `.env`.'
          });
        }

        return;
      }

      // /viewapproved
      if (interaction.commandName === 'viewapproved') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Nu ai permisiunea să folosești această comandă.',
            ephemeral: true
          });
          return;
        }

        await interaction.deferReply({ ephemeral: true });

        const startStr = interaction.options.getString('start', true);
        const endStr = interaction.options.getString('end', true);
        const start = parseDateDDMMYYYY(startStr);
        const end = parseDateDDMMYYYY(endStr);

        if (!start || !end) {
          await interaction.editReply({
            content: 'Formatează datele ca DD.MM.YYYY'
          });
          return;
        }

        end.setUTCHours(23, 59, 59, 999);

        const data = loadData();
        const results = data.requests
          .filter(r => r.status === 'approved' && r.startDate)
          .filter(r => {
            const reqStart = parseDateDDMMYYYY(r.startDate);
            if (!reqStart) return false;
            return reqStart >= start && reqStart <= end;
          });

        if (results.length === 0) {
          await interaction.editReply({
            content: `Nu s-au găsit cereri aprobate între ${startStr} și ${endStr}.`
          });
          return;
        }

        const max = 20;
        const chunks = results.slice(0, max).map(r =>
          `• ID: \`${r.id}\` — <@${r.userId}> — Nume: **${r.name}** — ${r.startDate} → ${r.endDate} — Aprobat de: ${r.approvedBy ? `<@${r.approvedBy}>` : '—'} la ${r.approvedAt ? new Date(r.approvedAt).toLocaleString() : '—'}`
        );

        const reply =
          `Găsite ${results.length} cereri aprobate între ${startStr} și ${endStr}. ` +
          `Afișez primele ${Math.min(results.length, max)}:\n\n${chunks.join('\n')}`;

        await interaction.editReply({ content: reply });
        return;
      }

      // /today
      if (interaction.commandName === 'today') {
        await interaction.deferReply({ ephemeral: true });

        const dateStr = interaction.options.getString('date', true);
        const target = parseDateDDMMYYYY(dateStr);

        if (!target) {
          await interaction.editReply({
            content: 'Format incorect — folosește DD.MM.YYYY'
          });
          return;
        }

        const dayStart = new Date(Date.UTC(
          target.getUTCFullYear(),
          target.getUTCMonth(),
          target.getUTCDate(),
          0, 0, 0
        ));

        const dayEnd = new Date(Date.UTC(
          target.getUTCFullYear(),
          target.getUTCMonth(),
          target.getUTCDate(),
          23, 59, 59, 999
        ));

        const data = loadData();

        const results = data.requests
          .filter(r => r.status === 'approved')
          .filter(r => {
            const reqStart = parseDateDDMMYYYY(r.startDate);
            if (!reqStart) return false;

            let reqEnd = null;
            if (typeof r.endDate === 'string' && r.endDate.toLowerCase() !== 'nedefinit') {
              reqEnd = parseDateDDMMYYYY(r.endDate);
            }

            if (!reqEnd) return reqStart <= dayEnd;
            return reqStart <= dayEnd && reqEnd >= dayStart;
          });

        if (results.length === 0) {
          await interaction.editReply({
            content: `Nimeni nu este învoit pe ${dateStr}.`
          });
          return;
        }

        const max = 50;
        const list = results
          .slice(0, max)
          .map(r => {
            const approvedBy = r.approvedBy ? `<@${r.approvedBy}>` : '—';
            const approvedAt = r.approvedAt ? new Date(r.approvedAt).toLocaleString() : '—';
            return `• <@${r.userId}> — **${r.name}** — ${r.startDate} → ${r.endDate || 'Nedefinit'} — aprobat de ${approvedBy} la ${approvedAt} (ID: \`${r.id}\`)`;
          })
          .join('\n');

        await interaction.editReply({
          content: `📅 Învoiți pe ${dateStr} (găsite ${results.length}):\n\n${list}`
        });
        return;
      }

      // /blacklist
      if (interaction.commandName === 'blacklist') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate adăuga în blacklist.',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('blacklist_modal')
          .setTitle('Adaugă în Blacklist');

        const inputNume = new TextInputBuilder()
          .setCustomId('bl_nume')
          .setLabel('Nume')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const inputMotiv = new TextInputBuilder()
          .setCustomId('bl_motiv')
          .setLabel('Motiv')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        const inputExp = new TextInputBuilder()
          .setCustomId('bl_expirare')
          .setLabel('Data de expirare (DD.MM.YYYY) sau Nedefinit')
          .setStyle(TextInputStyle.Short)
          .setRequired(false);

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputNume),
          new ActionRowBuilder().addComponents(inputMotiv),
          new ActionRowBuilder().addComponents(inputExp)
        );

        await interaction.showModal(modal);
        return;
      }

      // /isblacklist
      if (interaction.commandName === 'isblacklist') {
        await interaction.deferReply({ ephemeral: true });

        const name = interaction.options.getString('name', true).trim();
        if (!name) {
          await interaction.editReply({
            content: 'Introdu un nume valid.'
          });
          return;
        }

        const bl = loadBlacklist();
        const now = new Date();

        const matches = bl.entries.filter(e => {
          if (!e.name) return false;
          const a = e.name.toLowerCase();
          const b = name.toLowerCase();
          return a === b || a.includes(b) || b.includes(a);
        });

        if (matches.length === 0) {
          await interaction.editReply({
            content: `✳️ **${name}** nu apare în blacklist.`
          });
          return;
        }

        const lines = matches.map(entry => {
          let status;

          if (
            entry.expires &&
            typeof entry.expires === 'string' &&
            entry.expires.toLowerCase() !== 'nedefinit'
          ) {
            const expDate = parseDateDDMMYYYY(entry.expires);
            if (!expDate) {
              status = `⚠️ Data expirare invalidă: ${entry.expires}`;
            } else if (expDate < now) {
              status = `⚪ Expirat la ${entry.expires}`;
            } else {
              status = `🔴 Activ până la ${entry.expires}`;
            }
          } else {
            status = '🔴 Activ (fără expirare)';
          }

          const addedBy = entry.addedBy ? `<@${entry.addedBy}>` : '—';
          const addedAt = entry.addedAt ? new Date(entry.addedAt).toLocaleString() : '—';

          return `• **${entry.name}** — Motiv: ${entry.reason} — ${status}\n  Adăugat de: ${addedBy} la ${addedAt} (ID: \`${entry.id}\`)`;
        });

        await interaction.editReply({
          content: `🔎 Rezultate pentru **${name}** (${matches.length} găsite):\n\n${lines.join('\n\n')}`
        });
        return;
      }

      // /regulament
      if (interaction.commandName === 'regulament') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate folosi această comandă.',
            ephemeral: true
          });
          return;
        }

        const rules = loadRules();
        const count = rules.chapters.length;

        const embed = new EmbedBuilder()
          .setTitle('📚 Administrare regulament')
          .setDescription(
            [
              `Capitole existente: **${count}**`,
              '',
              '• Creează capitol nou',
              '• Editează capitol existent',
              '• Șterge capitol',
              '• Republică regulamentul în canal',
              '• Postează/actualizează panoul public pentru membri'
            ].join('\n')
          )
          .setColor(0x5865F2);

        await interaction.reply({
          embeds: [embed],
          components: [buildAdminRulesPanel()],
          ephemeral: true
        });
        return;
      }

      // /members
      if (interaction.commandName === 'members') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate folosi această comandă.',
            ephemeral: true
          });
          return;
        }

        const sub = interaction.options.getSubcommand();

        if (sub === 'add') {
          const name = interaction.options.getString('name', true).trim();
          const rank = interaction.options.getString('rank', true).trim();

          if (!name || !rank) {
            await interaction.reply({
              content: 'Numele și rank-ul sunt obligatorii.',
              ephemeral: true
            });
            return;
          }

          const data = loadMembers();
          const exists = data.members.find(
            m => normalizeMemberName(m.name) === normalizeMemberName(name)
          );

          if (exists) {
            await interaction.reply({
              content: `Există deja un membru cu numele **${exists.name}**.`,
              ephemeral: true
            });
            return;
          }

          const member = {
            id: `member_${Date.now()}`,
            name,
            rank,
            createdBy: interaction.user.id,
            createdAt: new Date().toISOString()
          };

          data.members.push(member);
          saveMembers(data);

          await interaction.reply({
            content: `✅ Membrul **${name}** a fost adăugat cu rank **${rank}**.`,
            ephemeral: true
          });
          return;
        }

        if (sub === 'edit') {
          const name = interaction.options.getString('name', true).trim();
          const newRank = interaction.options.getString('rank', true).trim();

          if (!name || !newRank) {
            await interaction.reply({
              content: 'Numele și noul rank sunt obligatorii.',
              ephemeral: true
            });
            return;
          }

          const data = loadMembers();

          const member = data.members.find(
            m => normalizeMemberName(m.name) === normalizeMemberName(name)
          );

          if (!member) {
            await interaction.reply({
              content: `Nu am găsit niciun membru cu numele **${name}**.`,
              ephemeral: true
            });
            return;
          }

          const oldRank = member.rank;
          member.rank = newRank;
          member.updatedBy = interaction.user.id;
          member.updatedAt = new Date().toISOString();

          saveMembers(data);

          await interaction.reply({
            content: `✅ Rank-ul membrului **${member.name}** a fost modificat din **${oldRank}** în **${newRank}**.`,
            ephemeral: true
          });
          return;
        }

        if (sub === 'remove') {
          const name = interaction.options.getString('name', true).trim();
          const data = loadMembers();

          const member = data.members.find(
            m => normalizeMemberName(m.name) === normalizeMemberName(name)
          );

          if (!member) {
            await interaction.reply({
              content: `Nu am găsit niciun membru cu numele **${name}**.`,
              ephemeral: true
            });
            return;
          }

          data.members = data.members.filter(m => m.id !== member.id);
          saveMembers(data);

          cleanupMemberFromClanRobs(member.id);

          await interaction.reply({
            content: `✅ Membrul **${member.name}** a fost șters și eliminat din toate Clan Rob-urile salvate.`,
            ephemeral: true
          });
          return;
        }

        if (sub === 'list') {
          const members = getSortedMembers();

          if (!members.length) {
            await interaction.reply({
              content: 'Nu există membri salvați.',
              ephemeral: true
            });
            return;
          }

          const lines = members.slice(0, 100).map((m, i) => {
            return `${i + 1}. **${m.name}** — Rank: **${m.rank}**`;
          });

          await interaction.reply({
            content:
              `📋 Membri salvați (${members.length}):\n\n` +
              lines.join('\n') +
              (members.length > 100 ? '\n\n...lista a fost limitată la primele 100 rezultate.' : ''),
            ephemeral: true
          });
          return;
        }
      }

      // /newclanrob
      if (interaction.commandName === 'newclanrob') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate folosi această comandă.',
            ephemeral: true
          });
          return;
        }

        const members = getSortedMembers();
        if (!members.length) {
          await interaction.reply({
            content: 'Nu există membri în listă. Adaugă mai întâi membri cu `/members add`.',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('newclanrob_date_modal')
          .setTitle('Clan Rob nou');

        const inputDate = new TextInputBuilder()
          .setCustomId('newclanrob_date')
          .setLabel('Data Clan Rob (DD.MM.YYYY)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setPlaceholder('Ex: 14.03.2026');

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputDate)
        );

        await interaction.showModal(modal);
        return;
      }

      // /clanrobtop
      if (interaction.commandName === 'clanrobtop') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate folosi această comandă.',
            ephemeral: true
          });
          return;
        }

        const startStr = interaction.options.getString('start', true).trim();
        const endStr = interaction.options.getString('end', true).trim();

        const start = parseDateDDMMYYYY(startStr);
        const end = parseDateDDMMYYYY(endStr);

        if (!start || !end) {
          await interaction.reply({
            content: 'Date invalide. Folosește formatul DD.MM.YYYY.',
            ephemeral: true
          });
          return;
        }

        if (end < start) {
          await interaction.reply({
            content: 'Data de sfârșit nu poate fi mai mică decât data de început.',
            ephemeral: true
          });
          return;
        }

        end.setUTCHours(23, 59, 59, 999);

        const robData = loadClanRobs();
        const membersData = loadMembers();

        const validRobs = robData.robs.filter(rob => {
          const robDate = parseDateDDMMYYYY(rob.date);
          if (!robDate) return false;
          return robDate >= start && robDate <= end;
        });

        if (!validRobs.length) {
          await interaction.reply({
            content: `Nu există Clan Rob-uri între **${startStr}** și **${endStr}**.`,
            ephemeral: true
          });
          return;
        }

        const counts = new Map();

        for (const rob of validRobs) {
          const ids = Array.isArray(rob.memberIds) ? rob.memberIds : [];
          for (const memberId of ids) {
            counts.set(memberId, (counts.get(memberId) || 0) + 1);
          }
        }

        const top = membersData.members
          .map(member => ({
            ...member,
            total: counts.get(member.id) || 0
          }))
          .filter(x => x.total > 0)
          .sort((a, b) => {
            if (b.total !== a.total) return b.total - a.total;
            return a.name.localeCompare(b.name, 'ro');
          });

        if (!top.length) {
          await interaction.reply({
            content: `Nu există membri activi în Clan Rob-urile dintre **${startStr}** și **${endStr}**.`,
            ephemeral: true
          });
          return;
        }

        const lines = top.slice(0, 50).map((m, i) => {
          return `**${i + 1}.** ${m.name} — Rank: **${m.rank}** — **${m.total}** participări`;
        });

        await interaction.reply({
          content:
            `🏆 **Clan Rob Top**\nPerioadă: **${startStr}** → **${endStr}**\nClan Rob-uri găsite: **${validRobs.length}**\n\n` +
            lines.join('\n')
        });
        return;
      }
    }

    //Pushing buttons
    // ----------------------------
    if (interaction.isButton()) {
      if (interaction.customId === 'cerere_btn') {
        const modal = new ModalBuilder()
          .setCustomId('cerere_modal')
          .setTitle('Cerere de inactivitate');

        const inputNume = new TextInputBuilder()
          .setCustomId('nume')
          .setLabel('Nume (cum apare pe joc)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const inputMotiv = new TextInputBuilder()
          .setCustomId('motiv')
          .setLabel('Motivul inactivității')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        const inputStart = new TextInputBuilder()
          .setCustomId('data_inceput')
          .setLabel('Data de început (DD.MM.YYYY)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);

        const inputEnd = new TextInputBuilder()
          .setCustomId('data_sfarsit')
          .setLabel('Data de sfârșit (DD.MM.YYYY)')
          .setStyle(TextInputStyle.Short)
          .setRequired(false);

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputNume),
          new ActionRowBuilder().addComponents(inputMotiv),
          new ActionRowBuilder().addComponents(inputStart),
          new ActionRowBuilder().addComponents(inputEnd),
        );

        await interaction.showModal(modal);
        return;
      }

      //lectura
      if (interaction.customId === 'rules_read_button') {
        const rules = loadRules();
        const chapters = sortChapters(rules.chapters);

        if (!chapters.length) {
          await interaction.reply({
            content: 'Regulamentul nu are încă niciun capitol.',
            ephemeral: true
          });
          return;
        }

        const select = buildRulesSelect(chapters, 'rules_member_select', 'Selectează capitolul');
        await interaction.reply({
          content: 'Alege capitolul pe care vrei să îl citești:',
          components: [new ActionRowBuilder().addComponents(select)],
          ephemeral: true
        });
        return;
      }

      //Amintiri din copilarie
      if (interaction.customId === 'rules_admin_create') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('rules_create_modal')
          .setTitle('Creează capitol nou');

        const inputTitle = new TextInputBuilder()
          .setCustomId('rules_create_title')
          .setLabel('Titlu capitol')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(100);

        const inputOrder = new TextInputBuilder()
          .setCustomId('rules_create_order')
          .setLabel('Poziție (număr)')
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setPlaceholder('Lasă gol pentru ultima poziție');

        const inputContent = new TextInputBuilder()
          .setCustomId('rules_create_content')
          .setLabel('Conținut capitol')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputTitle),
          new ActionRowBuilder().addComponents(inputOrder),
          new ActionRowBuilder().addComponents(inputContent)
        );

        await interaction.showModal(modal);
        return;
      }

      //captitole
      if (interaction.customId === 'rules_admin_edit') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const rules = loadRules();
        const chapters = sortChapters(rules.chapters);

        if (!chapters.length) {
          await interaction.reply({
            content: 'Nu există capitole de editat.',
            ephemeral: true
          });
          return;
        }

        const select = buildRulesSelect(chapters, 'rules_staff_edit_select', 'Alege capitolul de editat');
        await interaction.reply({
          content: 'Selectează capitolul pe care vrei să îl editezi:',
          components: [new ActionRowBuilder().addComponents(select)],
          ephemeral: true
        });
        return;
      }

      //toate trebuie sterse
      if (interaction.customId === 'rules_admin_delete') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const rules = loadRules();
        const chapters = sortChapters(rules.chapters);

        if (!chapters.length) {
          await interaction.reply({
            content: 'Nu există capitole de șters.',
            ephemeral: true
          });
          return;
        }

        const select = buildRulesSelect(chapters, 'rules_staff_delete_select', 'Alege capitolul de șters');
        await interaction.reply({
          content: 'Selectează capitolul pe care vrei să îl ștergi:',
          components: [new ActionRowBuilder().addComponents(select)],
          ephemeral: true
        });
        return;
      }

      //Imprimanta
      if (interaction.customId === 'rules_admin_publish') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        await interaction.deferReply({ ephemeral: true });

        try {
          await republishAllRules();
          await announceRulesUpdate('Regulamentul a fost republicat.');
          await interaction.editReply({
            content: '✅ Regulamentul a fost republicat în canal.'
          });
        } catch (e) {
          console.error(e);
          await interaction.editReply({
            content: `❌ Eroare la republicare: ${e.message}`
          });
        }
        return;
      }

      //Pulicare finala
      if (interaction.customId === 'rules_admin_panel') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        await interaction.deferReply({ ephemeral: true });

        try {
          await publishRulesPanel();
          await interaction.editReply({
            content: '✅ Panoul public pentru regulament a fost postat/actualizat.'
          });
        } catch (e) {
          console.error(e);
          await interaction.editReply({
            content: `❌ Eroare: ${e.message}`
          });
        }
        return;
      }

      //Salahorie
      if (interaction.customId === 'clanrob_add_members') {
        const draft = clanRobDrafts.get(interaction.user.id);

        if (!draft) {
          await interaction.reply({
            content: 'Sesiunea pentru Clan Rob a expirat. Rulează din nou `/newclanrob`.',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('clanrob_filter_modal')
          .setTitle('Filtru membri Clan Rob');

        const rankInput = new TextInputBuilder()
          .setCustomId('clanrob_filter_rank')
          .setLabel('Rank (ex: Rank 1 / Rank 2 / Rank 5)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setPlaceholder('Ex: Rank 1');

        const nameInput = new TextInputBuilder()
          .setCustomId('clanrob_filter_name')
          .setLabel('Caută după nume (opțional)')
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setPlaceholder('Ex: mar');

        modal.addComponents(
          new ActionRowBuilder().addComponents(rankInput),
          new ActionRowBuilder().addComponents(nameInput)
        );

        await interaction.showModal(modal);
        return;
      }

      // clanrob: vezi selectați
      if (interaction.customId === 'clanrob_show_selected') {
        const draft = clanRobDrafts.get(interaction.user.id);

        if (!draft) {
          await interaction.reply({
            content: 'Sesiunea pentru Clan Rob a expirat. Rulează din nou `/newclanrob`.',
            ephemeral: true
          });
          return;
        }

        await interaction.reply({
          content: buildClanRobSummaryText(draft),
          ephemeral: true
        });
        return;
      }

      //ctrl+s
      if (interaction.customId === 'clanrob_save') {
        const draft = clanRobDrafts.get(interaction.user.id);

        if (!draft) {
          await interaction.reply({
            content: 'Sesiunea pentru Clan Rob a expirat. Rulează din nou `/newclanrob`.',
            ephemeral: true
          });
          return;
        }

        const selectedIds = [...draft.selectedIds];

        if (!selectedIds.length) {
          await interaction.reply({
            content: 'Selectează cel puțin un membru înainte de salvare.',
            ephemeral: true
          });
          return;
        }

        const robData = loadClanRobs();
        robData.robs.push({
          id: `rob_${Date.now()}`,
          date: draft.date,
          memberIds: selectedIds,
          createdBy: interaction.user.id,
          createdAt: new Date().toISOString()
        });
        saveClanRobs(robData);

        const members = loadMembers().members
          .filter(m => selectedIds.includes(m.id))
          .sort((a, b) => a.name.localeCompare(b.name, 'ro'));

        clanRobDrafts.delete(interaction.user.id);

        const lines = members.map(m => `• ${formatMemberLine(m)}`);
        let message =
          `✅ Clan Rob salvat pentru **${draft.date}**.\n` +
          `Membri selectați (${members.length}):\n` +
          lines.join('\n');

        if (message.length > 1900) {
          message =
            `✅ Clan Rob salvat pentru **${draft.date}**.\n` +
            `Membri selectați: **${members.length}**.`;
        }

        await interaction.reply({
          content: message,
          ephemeral: true
        });
        return;
      }

      //n-am cu cine
      if (interaction.customId === 'clanrob_cancel') {
        clanRobDrafts.delete(interaction.user.id);

        await interaction.reply({
          content: '❌ Adăugarea Clan Rob-ului a fost anulată.',
          ephemeral: true
        });
        return;
      }

      // approve / deny pentru cererile de inactivitate
      if (interaction.customId?.startsWith('approve_') || interaction.customId?.startsWith('deny_')) {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate apăsa aceste butoane.',
            ephemeral: true
          });
          return;
        }

        const [action, ...rest] = interaction.customId.split('_');
        const id = rest.join('_');

        const data = loadData();
        const req = data.requests.find(r => r.id === id);

        if (!req) {
          await interaction.reply({
            content: 'Cererea nu a fost găsită (posibil deja procesată).',
            ephemeral: true
          });
          return;
        }

        if (req.status !== 'pending') {
          await interaction.reply({
            content: `Cererea are status: ${req.status}.`,
            ephemeral: true
          });
          return;
        }

        req.status = action === 'approve' ? 'approved' : 'denied';
        req.approvedBy = interaction.user.id;
        req.approvedAt = new Date().toISOString();
        saveData(data);

        try {
          const user = await client.users.fetch(req.userId);

          const dmText =
            action === 'approve'
              ? `✅ Cererea ta a fost aprobată de către staff.\nNume: ${req.name}\nMotiv: ${req.reason}\nPerioadă: ${req.startDate} → ${req.endDate}`
              : `❌ Cererea ta a fost respinsă de către staff.\nNume: ${req.name}\nMotiv: ${req.reason}\nPerioadă: ${req.startDate} → ${req.endDate}`;

          await user.send({ content: dmText }).catch(e => {
            console.warn('Nu am putut trimite DM la user:', e.message);
          });
        } catch (e) {
          console.warn('Eroare fetch user pentru DM:', e);
        }

        try {
          if (interaction.message?.deletable) {
            await interaction.message.delete();
          }
        } catch (e) {
          console.warn('Nu am putut șterge mesajul staff:', e.message);
        }

        await interaction.reply({
          content: `Cererea a fost ${action === 'approve' ? 'aprobată' : 'respinsă'} și userul a fost notificat.`,
          ephemeral: true
        });
        return;
      }
    }

    //lectura
    if (interaction.isStringSelectMenu()) {
      //membru citește capitol
      if (interaction.customId === 'rules_member_select') {
        const chapterId = interaction.values[0];
        const rules = loadRules();
        const chapters = sortChapters(rules.chapters);
        const idx = chapters.findIndex(c => c.id === chapterId);

        if (idx === -1) {
          await interaction.reply({
            content: 'Capitolul selectat nu mai există.',
            ephemeral: true
          });
          return;
        }

        const chapter = chapters[idx];
        const embed = buildRuleEmbed(chapter, idx + 1, chapters.length);

        await interaction.update({
          content: 'Capitol selectat:',
          embeds: [embed],
          components: [
            new ActionRowBuilder().addComponents(
              buildRulesSelect(chapters, 'rules_member_select', 'Selectează alt capitol')
            )
          ]
        });
        return;
      }

      //staff selectează capitol pentru editare
      if (interaction.customId === 'rules_staff_edit_select') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const chapterId = interaction.values[0];
        const rules = loadRules();
        const chapter = rules.chapters.find(c => c.id === chapterId);

        if (!chapter) {
          await interaction.reply({
            content: 'Capitolul nu mai există.',
            ephemeral: true
          });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId(`rules_edit_modal:${chapter.id}`)
          .setTitle('Editează capitol');

        const inputTitle = new TextInputBuilder()
          .setCustomId('rules_edit_title')
          .setLabel('Titlu capitol')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(100)
          .setValue(String(chapter.title || '').slice(0, 100));

        const inputOrder = new TextInputBuilder()
          .setCustomId('rules_edit_order')
          .setLabel('Poziție (număr)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setValue(String(chapter.order || 1));

        const inputContent = new TextInputBuilder()
          .setCustomId('rules_edit_content')
          .setLabel('Conținut capitol')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setValue((chapter.content || '').slice(0, 4000));

        modal.addComponents(
          new ActionRowBuilder().addComponents(inputTitle),
          new ActionRowBuilder().addComponents(inputOrder),
          new ActionRowBuilder().addComponents(inputContent)
        );

        await interaction.showModal(modal);
        return;
      }

      //staff selectează capitol pentru ștergere
      if (interaction.customId === 'rules_staff_delete_select') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const chapterId = interaction.values[0];
        const rules = loadRules();
        const chapter = rules.chapters.find(c => c.id === chapterId);

        if (!chapter) {
          await interaction.reply({
            content: 'Capitolul nu mai există.',
            ephemeral: true
          });
          return;
        }

        const rulesChannel = await getRulesChannel().catch(() => null);

        if (chapter.messageId && rulesChannel) {
          try {
            const msg = await rulesChannel.messages.fetch(chapter.messageId);
            await msg.delete().catch(() => null);
          } catch {}
        }

        rules.chapters = rules.chapters.filter(c => c.id !== chapterId);
        saveRules(rules);

        await republishAllRules().catch(() => null);
        await announceRulesUpdate(`A fost șters capitolul **${chapter.title}**.`);

        await interaction.update({
          content: `✅ Capitolul **${chapter.title}** a fost șters.`,
          components: [],
          embeds: []
        });
        return;
      }

      //clanrob member select
      if (interaction.customId === 'clanrob_member_select') {
        const draft = clanRobDrafts.get(interaction.user.id);

        if (!draft) {
          await interaction.reply({
            content: 'Sesiunea pentru Clan Rob a expirat. Rulează din nou `/newclanrob`.',
            ephemeral: true
          });
          return;
        }

        let added = 0;
        for (const id of interaction.values) {
          if (!draft.selectedIds.has(id)) {
            draft.selectedIds.add(id);
            added++;
          }
        }

        clanRobDrafts.set(interaction.user.id, draft);

        await interaction.update({
          content:
            `✅ Au fost adăugați **${added}** membri noi.\n\n` +
            buildClanRobSummaryText(draft),
          components: buildClanRobMainComponents()
        });
        return;
      }
    }

    //Modal submit
    // ----------------------------
    if (interaction.isModalSubmit()) {
      // anunt
      if (interaction.customId === 'announcement_modal') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate posta anunțuri.',
            ephemeral: true
          });
          return;
        }

        const title = interaction.fields.getTextInputValue('announcement_title').trim();
        const message = interaction.fields.getTextInputValue('announcement_message').trim();

        if (!title || !message) {
          await interaction.reply({
            content: 'Titlul și mesajul sunt obligatorii.',
            ephemeral: true
          });
          return;
        }

        const announcementChannel = await client.channels.fetch(ANNOUNCEMENTS_CHANNEL_ID).catch(() => null);
        if (!announcementChannel) {
          await interaction.reply({
            content: 'Canalul de anunțuri nu a fost găsit. Verifică ANNOUNCEMENTS_CHANNEL_ID din .env.',
            ephemeral: true
          });
          return;
        }

        const cleanMessage = normalizeAnnouncementText(message);
        const header = `# 📢 ${title}`;
        const fullText = `${header}\n\n${cleanMessage}`;
        const allParts = splitMessagePreserveLines(fullText, 2000);

        if (!allParts.length) {
          await interaction.reply({
            content: 'Nu am putut procesa anunțul.',
            ephemeral: true
          });
          return;
        }

        for (let i = 0; i < allParts.length; i++) {
          const isLast = i === allParts.length - 1;

          await announcementChannel.send({
            content: isLast ? `${allParts[i]}\n\n@everyone` : allParts[i],
            allowedMentions: { parse: ['everyone'] }
          });
        }

        await interaction.reply({
          content: `✅ Anunțul a fost postat în <#${ANNOUNCEMENTS_CHANNEL_ID}>.`,
          ephemeral: true
        });
        return;
      }

      // cerere inactivitate
      if (interaction.customId === 'cerere_modal') {
        const name = interaction.fields.getTextInputValue('nume').trim();
        const reason = interaction.fields.getTextInputValue('motiv').trim();
        const startDateStr = interaction.fields.getTextInputValue('data_inceput').trim();

        const endDateRaw = interaction.fields.getTextInputValue('data_sfarsit');
        const endDateStr = endDateRaw ? endDateRaw.trim() : 'Nedefinit';

        const parsedStart = parseDateDDMMYYYY(startDateStr);
        if (!parsedStart) {
          await interaction.reply({
            content: 'Format data început incorect (folosește DD.MM.YYYY).',
            ephemeral: true
          });
          return;
        }

        if (endDateStr && endDateStr.toLowerCase() !== 'nedefinit') {
          const parsedEnd = parseDateDDMMYYYY(endDateStr);
          if (!parsedEnd) {
            await interaction.reply({
              content: 'Format data sfârșit incorect (folosește DD.MM.YYYY sau lasă gol).',
              ephemeral: true
            });
            return;
          }

          if (parsedEnd < parsedStart) {
            await interaction.reply({
              content: 'Data de sfârșit nu poate fi mai mică decât data de început.',
              ephemeral: true
            });
            return;
          }
        }


        const id = nextId();
        const request = {
          id,
          userId: interaction.user.id,
          name,
          reason,
          startDate: startDateStr,
          endDate: endDateStr || 'Nedefinit',
          status: 'pending',
          createdAt: new Date().toISOString(),
        };

        const data = loadData();
        data.requests.push(request);
        saveData(data);

        await interaction.reply({
          content: '✅ Cererea ta a fost trimisă moderatorilor.',
          ephemeral: true
        });

        try {
          const ch = await client.channels.fetch(STAFF_CHANNEL_ID);
          if (!ch) throw new Error('Staff channel not found');

          const staffEmbed = new EmbedBuilder()
            .setTitle('📩 Cerere nouă de inactivitate')
            .setColor(0xF1C40F)
            .addFields(
              { name: 'User', value: `<@${interaction.user.id}>`, inline: true },
              { name: 'Nume', value: name, inline: true },
              { name: '\u200B', value: '\u200B', inline: true },
              { name: 'Motiv', value: reason },
              { name: 'Data de început', value: startDateStr, inline: true },
              { name: 'Data de sfârșit', value: endDateStr || 'Nedefinit', inline: true },
            )
            .setFooter({ text: `ID: ${id}` })
            .setTimestamp();

          const approveBtn = new ButtonBuilder()
            .setCustomId(`approve_${id}`)
            .setLabel('Approve')
            .setStyle(ButtonStyle.Success);

          const denyBtn = new ButtonBuilder()
            .setCustomId(`deny_${id}`)
            .setLabel('Deny')
            .setStyle(ButtonStyle.Danger);

          await ch.send({
            embeds: [staffEmbed],
            components: [new ActionRowBuilder().addComponents(approveBtn, denyBtn)]
          });
        } catch (e) {
          console.error('Eroare trimitere la staff channel:', e);
        }

        return;
      }

      //blacklist modal
      if (interaction.customId === 'blacklist_modal') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate adăuga în blacklist.',
            ephemeral: true
          });
          return;
        }

        const name = interaction.fields.getTextInputValue('bl_nume').trim();
        const reason = interaction.fields.getTextInputValue('bl_motiv').trim();
        const expiryRaw = interaction.fields.getTextInputValue('bl_expirare')
          ? interaction.fields.getTextInputValue('bl_expirare').trim()
          : 'Nedefinit';

        if (expiryRaw && expiryRaw.toLowerCase() !== 'nedefinit') {
          const p = parseDateDDMMYYYY(expiryRaw);
          if (!p) {
            await interaction.reply({
              content: 'Format data expirare incorect — folosește DD.MM.YYYY sau Nedefinit.',
              ephemeral: true
            });
            return;
          }
        }

        const id = nextId();
        const entry = {
          id,
          name,
          reason,
          expires: expiryRaw || 'Nedefinit',
          addedBy: interaction.user.id,
          addedAt: new Date().toISOString()
        };

        const bl = loadBlacklist();
        bl.entries.push(entry);
        saveBlacklist(bl);

        await interaction.reply({
          content: `✅ **${name}** a fost adăugat(ă) în blacklist.`,
          ephemeral: true
        });

        try {
          const ch = await client.channels.fetch(BLACKLIST_CHANNEL_ID);
          if (!ch) throw new Error('Blacklist channel not found');

          const embed = new EmbedBuilder()
            .setTitle('⛔ Blacklist nou')
            .setColor(0xE74C3C)
            .addFields(
              { name: 'Nume', value: entry.name, inline: true },
              { name: 'Adăugat de', value: `<@${entry.addedBy}>`, inline: true },
              { name: 'Expirare', value: entry.expires || 'Nedefinit', inline: true },
              { name: 'Motiv', value: entry.reason }
            )
            .setFooter({ text: `ID: ${entry.id}` })
            .setTimestamp();

          await ch.send({ embeds: [embed] });
        } catch (e) {
          console.error('Eroare trimitere blacklist la blacklist channel:', e);
        }

        return;
      }

      //creare capitol regulament
      if (interaction.customId === 'rules_create_modal') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const title = interaction.fields.getTextInputValue('rules_create_title').trim();
        const orderRaw = interaction.fields.getTextInputValue('rules_create_order').trim();
        const content = normalizeRuleText(
          interaction.fields.getTextInputValue('rules_create_content')
        );

        if (!title || !content) {
          await interaction.reply({
            content: 'Titlul și conținutul sunt obligatorii.',
            ephemeral: true
          });
          return;
        }

        const rules = loadRules();

        let order = getNextChapterOrder(rules.chapters);
        if (orderRaw) {
          const parsedOrder = Number(orderRaw);
          if (!Number.isInteger(parsedOrder) || parsedOrder < 1) {
            await interaction.reply({
              content: 'Poziția trebuie să fie un număr valid mai mare ca 0.',
              ephemeral: true
            });
            return;
          }
          order = parsedOrder;
        }

        const chapter = {
          id: `chapter_${Date.now()}`,
          title,
          order,
          content,
          messageId: null,
          createdBy: interaction.user.id,
          createdAt: new Date().toISOString()
        };

        rules.chapters.push(chapter);
        saveRules(rules);

        try {
          await republishAllRules();
          await announceRulesUpdate(`A fost adăugat un capitol nou: **${title}**.`);
        } catch (e) {
          console.error('republishAllRules error:', e);
        }

        await interaction.reply({
          content: `✅ Capitolul **${title}** a fost creat.`,
          ephemeral: true
        });
        return;
      }

      //editare capitol regulament
      if (interaction.customId.startsWith('rules_edit_modal:')) {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const chapterId = interaction.customId.split(':')[1];
        const title = interaction.fields.getTextInputValue('rules_edit_title').trim();
        const orderRaw = interaction.fields.getTextInputValue('rules_edit_order').trim();
        const content = normalizeRuleText(
          interaction.fields.getTextInputValue('rules_edit_content')
        );

        if (!title || !content) {
          await interaction.reply({
            content: 'Titlul și conținutul sunt obligatorii.',
            ephemeral: true
          });
          return;
        }

        const parsedOrder = Number(orderRaw);
        if (!Number.isInteger(parsedOrder) || parsedOrder < 1) {
          await interaction.reply({
            content: 'Poziția trebuie să fie un număr valid mai mare ca 0.',
            ephemeral: true
          });
          return;
        }

        const rules = loadRules();
        const chapter = rules.chapters.find(c => c.id === chapterId);

        if (!chapter) {
          await interaction.reply({
            content: 'Capitolul nu mai există.',
            ephemeral: true
          });
          return;
        }

        chapter.title = title;
        chapter.order = parsedOrder;
        chapter.content = content;
        chapter.updatedBy = interaction.user.id;
        chapter.updatedAt = new Date().toISOString();

        saveRules(rules);

        try {
          await republishAllRules();
          await announceRulesUpdate(`A fost actualizat capitolul **${title}**.`);
        } catch (e) {
          console.error('republishAllRules error:', e);
        }

        await interaction.reply({
          content: `✅ Capitolul **${title}** a fost actualizat.`,
          ephemeral: true
        });
        return;
      }

      // modal 1: data clanrob
      if (interaction.customId === 'newclanrob_date_modal') {
        if (!isStaff(interaction.member)) {
          await interaction.reply({
            content: 'Doar staff-ul poate face asta.',
            ephemeral: true
          });
          return;
        }

        const dateStr = interaction.fields.getTextInputValue('newclanrob_date').trim();
        const parsedDate = parseDateDDMMYYYY(dateStr);

        if (!parsedDate) {
          await interaction.reply({
            content: 'Data este invalidă. Folosește formatul DD.MM.YYYY.',
            ephemeral: true
          });
          return;
        }

        clanRobDrafts.set(interaction.user.id, {
          date: dateStr,
          selectedIds: new Set(),
          createdAt: Date.now()
        });

        await interaction.reply({
          content:
            `✅ Ai pornit un Clan Rob nou pentru data **${dateStr}**.\n\n` +
            `Apasă **Adaugă membri** ca să filtrezi după rank și nume.`,
          components: buildClanRobMainComponents(),
          ephemeral: true
        });
        return;
      }

      //modal v2: filtru rank + nume
      if (interaction.customId === 'clanrob_filter_modal') {
        const draft = clanRobDrafts.get(interaction.user.id);

        if (!draft) {
          await interaction.reply({
            content: 'Sesiunea pentru Clan Rob a expirat. Rulează din nou `/newclanrob`.',
            ephemeral: true
          });
          return;
        }

        const rank = interaction.fields.getTextInputValue('clanrob_filter_rank').trim();
        const name = interaction.fields.getTextInputValue('clanrob_filter_name').trim();

        if (!rank) {
          await interaction.reply({
            content: 'Rank-ul este obligatoriu.',
            ephemeral: true
          });
          return;
        }

        const filtered = filterMembersByRankAndName(rank, name);

        if (!filtered.length) {
          await interaction.reply({
            content:
              `Nu am găsit membri pentru rank **${rank}**` +
              (name ? ` și căutarea **${name}**.` : '.'),
            ephemeral: true
          });
          return;
        }

        if (filtered.length > 25) {
          await interaction.reply({
            content:
              `Am găsit **${filtered.length}** membri pentru rank **${rank}**` +
              (name ? ` și căutarea **${name}**` : '') +
              `. Restrânge căutarea după nume ca să ajungi la maximum 25 rezultate.`,
            ephemeral: true
          });
          return;
        }

        await interaction.reply({
          content:
            `Rezultate găsite: **${filtered.length}** pentru rank **${rank}**` +
            (name ? ` și căutarea **${name}**` : '') +
            `.\nSelectează membrii pe care vrei să-i adaugi la Clan Rob-ul din **${draft.date}**.`,
          components: buildClanRobFilteredComponents(filtered),
          ephemeral: true
        });
        return;
      }
    }
  } catch (err) {
    console.error('Interaction handler error:', err);

    try {
      if (interaction && !interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: 'A apărut o eroare.',
          ephemeral: true
        });
      }
    } catch {}
  }
});

client.login(TOKEN);
