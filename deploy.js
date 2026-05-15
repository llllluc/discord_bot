require('dotenv').config();
const { REST, Routes } = require('discord.js');

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN) {
  console.error('ERROR: TOKEN not set. Add TOKEN to your .env file.');
  process.exit(1);
}

if (!CLIENT_ID) {
  console.error('ERROR: CLIENT_ID not set. Add CLIENT_ID to your .env file.');
  process.exit(1);
}

if (!GUILD_ID) {
  console.error('ERROR: GUILD_ID not set. Add GUILD_ID to your .env file.');
  process.exit(1);
}

const commands = [
  {
    name: 'inactivitate',
    description: 'Postează formularul de cerere de inactivitate'
  },

  {
    name: 'anunt',
    description: 'Deschide formularul pentru postarea unui anunț în canalul de anunțuri (doar staff)'
  },

  {
    name: 'ask',
    description: 'Pune o întrebare AI (merge doar în chatbox)',
    options: [
      {
        name: 'prompt',
        description: 'Întrebarea ta',
        type: 3,
        required: true
      }
    ]
  },

  {
    name: 'viewapproved',
    description: 'Vezi cererile aprobate între 2 date (format DD.MM.YYYY)',
    options: [
      {
        name: 'start',
        description: 'Data start (ex: 28.02.2026)',
        type: 3,
        required: true
      },
      {
        name: 'end',
        description: 'Data end (ex: 01.03.2026)',
        type: 3,
        required: true
      }
    ]
  },

  {
    name: 'today',
    description: 'Vezi cine este învoire pentru o anumita zi (format DD.MM.YYYY)',
    options: [
      {
        name: 'date',
        description: 'Data (ex: 01.03.2026)',
        type: 3,
        required: true
      }
    ]
  },

  {
    name: 'blacklist',
    description: 'Adaugă o persoană în blacklist (doar staff). Deschide un formular.'
  },

  {
    name: 'isblacklist',
    description: 'Verifică dacă un nume este în blacklist',
    options: [
      {
        name: 'name',
        description: 'Numele pe care vrei să-l verifici',
        type: 3,
        required: true
      }
    ]
  },

  {
    name: 'regulament',
    description: 'Panou de administrare pentru regulament (doar staff)'
  },

  {
    name: 'members',
    description: 'Administrare membri pentru Clan Rob (doar staff)',
    options: [
      {
        name: 'add',
        description: 'Adaugă un membru',
        type: 1,
        options: [
          {
            name: 'name',
            description: 'Numele membrului',
            type: 3,
            required: true
          },
          {
            name: 'rank',
            description: 'Rank-ul membrului',
            type: 3,
            required: true
          }
        ]
      },
      {
        name: 'edit',
        description: 'Modifică rank-ul unui membru',
        type: 1,
        options: [
          {
            name: 'name',
            description: 'Numele membrului',
            type: 3,
            required: true
          },
          {
            name: 'rank',
            description: 'Noul rank al membrului',
            type: 3,
            required: true
          }
        ]
      },
      {
        name: 'remove',
        description: 'Șterge un membru',
        type: 1,
        options: [
          {
            name: 'name',
            description: 'Numele membrului',
            type: 3,
            required: true
          }
        ]
      },
      {
        name: 'list',
        description: 'Vezi lista membrilor salvați',
        type: 1
      }
    ]
  },

  {
    name: 'newclanrob',
    description: 'Creează un Clan Rob nou (doar staff)'
  },

  {
    name: 'clanrobtop',
    description: 'Top membri pe o perioadă (doar staff)',
    options: [
      {
        name: 'start',
        description: 'Data start (DD.MM.YYYY)',
        type: 3,
        required: true
      },
      {
        name: 'end',
        description: 'Data end (DD.MM.YYYY)',
        type: 3,
        required: true
      }
    ]
  }
];

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
  try {
    console.log('Registering commands...');

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    console.log('Commands registered successfully.');
  } catch (err) {
    console.error('Deploy error:', err);
  }
})();
