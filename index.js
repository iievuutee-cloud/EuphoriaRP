require('dotenv').config();

const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ButtonBuilder,
    ButtonStyle,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ChannelType,
    PermissionsBitField,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const app = express();
const PORT = process.env.PORT || 8080;

const {
    DISCORD_TOKEN,
    DISCORD_CLIENT_ID,
    DISCORD_CLIENT_SECRET,
    GUILD_ID,
    VERIFIED_ROLE_ID,
    VERIFY_CHANNEL_ID,
    CALLBACK_URL
} = process.env;

// EuphoriaRP kanalų ir rolių ID
const TICKET_PANEL_CHANNEL_ID = '1571696894730571816';
const TICKET_ARCHIVE_CATEGORY_ID = '1572648186076471487';
const JOIN_LOG_CHANNEL_ID = '1583101422533218355';

const TICKET_ROLES = {
    owner: '1571707894200664229',
    teamLead: '1571709970536333422',
    seniorAdmin: '1571710168410882118',
    admin: '1571710437639061554',
    developer: '1571709363536793620'
};

const TICKET_CATEGORIES = {
    pagalba: '1572648165826625586',
    skundai: '1572648172478664794',
    techninesProblemos: '1572648176958185533',
    pirkimai: '1572652642482659338',
    klaidos: '1572652632655265933',
    pasiulymai: '1572652648979497063',
    skundaiDelKomandu: '1572652620353376447',
    kompensacijos: '1572652638120706159',
    banoApeliacija: '1572652626003108002'
};

const CATEGORY_INFO = {
    pagalba: { label: 'Pagalba', emoji: '🆘', description: 'Klausimai ir bendro pobūdžio pagalba.' },
    skundai: { label: 'Skundai', emoji: '📣', description: 'Skundai dėl serverio ar kitų situacijų.' },
    techninesProblemos: { label: 'Techninės problemos', emoji: '⚙️', description: 'Prisijungimo, žaidimo ar techniniai nesklandumai.' },
    pirkimai: { label: 'Pirkimai ir parama', emoji: '💎', description: 'Pirkimai, parama ir su jais susiję klausimai.' },
    klaidos: { label: 'Pranešti apie klaidą', emoji: '🐞', description: 'Pranešimai apie rastas serverio klaidas.' },
    pasiulymai: { label: 'Pasiūlymai serveriui', emoji: '💡', description: 'Idėjos ir pasiūlymai serverio tobulinimui.' },
    skundaiDelKomandu: { label: 'Skundai dėl komandų', emoji: '👮', description: 'Skundai dėl frakcijų ar komandų veiksmų.' },
    kompensacijos: { label: 'Kompensacijų prašymas', emoji: '💰', description: 'Prašymai peržiūrėti kompensacijos galimybę.' },
    banoApeliacija: { label: 'Bano apeliacija', emoji: '🔨', description: 'Prašymas peržiūrėti paskirtą draudimą.' }
};

const MAIN_STAFF_ROLES = [
    TICKET_ROLES.owner,
    TICKET_ROLES.teamLead,
    TICKET_ROLES.seniorAdmin,
    TICKET_ROLES.admin
];

const RESTRICTED_STAFF_ROLES = [
    TICKET_ROLES.owner,
    TICKET_ROLES.teamLead,
    TICKET_ROLES.seniorAdmin
];

const TICKET_ACCESS = {
    pagalba: MAIN_STAFF_ROLES,
    skundai: MAIN_STAFF_ROLES,
    techninesProblemos: [...MAIN_STAFF_ROLES, TICKET_ROLES.developer],
    pirkimai: MAIN_STAFF_ROLES,
    klaidos: [...MAIN_STAFF_ROLES, TICKET_ROLES.developer],
    pasiulymai: MAIN_STAFF_ROLES,
    skundaiDelKomandu: MAIN_STAFF_ROLES,
    kompensacijos: RESTRICTED_STAFF_ROLES,
    banoApeliacija: RESTRICTED_STAFF_ROLES
};

const requiredVariables = [
    'DISCORD_TOKEN',
    'DISCORD_CLIENT_ID',
    'DISCORD_CLIENT_SECRET',
    'GUILD_ID',
    'VERIFIED_ROLE_ID',
    'VERIFY_CHANNEL_ID',
    'CALLBACK_URL'
];

const missingVariables = requiredVariables.filter(name => !process.env[name]);

if (missingVariables.length) {
    console.error('Trūksta nustatymų:', missingVariables.join(', '));
    process.exit(1);
}

const VERIFY_URL = `${new URL(CALLBACK_URL).origin}/verify`;

const VERIFY_IMAGE_URL = 'https://cdn.discordapp.com/attachments/1572314041144057967/1583168790479511573/f0fdc113-f85d-4325-82e1-8ca59c078170.png';

const TICKET_BANNER_URL = 'https://media.discordapp.net/attachments/1572314041144057967/1583219081132122132/99e671b6-1753-4160-af5f-1a9a497ee06e.png?ex=6b25972b&is=6b2445ab&hm=5e2ac794a558df60ec88cdcfa43d0cb4a11299f17220d2f36344356d77262519&format=webp&quality=lossless&width=1536&height=864';

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

const verificationStates = new Map();

// Bilietų duomenų saugojimas
// Railway aplinkoje TICKET_DATA_DIR turi būti /data,
// o prie Railway paslaugos turi būti prijungtas Volume su mount path /data.
const DATA_DIR = process.env.TICKET_DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tickets.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

let ticketStore = {
    nextTicketNumber: 1,
    tickets: {}
};

try {
    if (fs.existsSync(DATA_FILE)) {
        const loaded = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

        ticketStore = {
            nextTicketNumber: Number(loaded.nextTicketNumber) || 1,
            tickets: loaded.tickets && typeof loaded.tickets === 'object'
                ? loaded.tickets
                : {}
        };
    }
} catch (error) {
    console.error('Nepavyko nuskaityti ticket duomenų failo:', error);
}

let saveQueue = Promise.resolve();

function saveTicketStore() {
    saveQueue = saveQueue.then(async () => {
        const tempFile = `${DATA_FILE}.tmp`;

        fs.writeFileSync(
            tempFile,
            JSON.stringify(ticketStore, null, 2),
            'utf8'
        );

        fs.renameSync(tempFile, DATA_FILE);
    }).catch(error => {
        console.error('Nepavyko išsaugoti ticket duomenų:', error);
    });

    return saveQueue;
}

app.get('/health', (req, res) => {
    res.send('EuphoriaRP veikia!');
});

// Discord paskyros patvirtinimo pradžia
app.get('/verify', (req, res) => {
    const state = crypto.randomUUID();

    verificationStates.set(
        state,
        Date.now() + 10 * 60 * 1000
    );

    const params = new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        redirect_uri: CALLBACK_URL,
        response_type: 'code',
        scope: 'identify',
        state
    });

    res.redirect(
        `https://discord.com/oauth2/authorize?${params.toString()}`
    );
});

// Discord OAuth2 atsakymas ir Patvirtintas rolės suteikimas
app.get('/auth/discord/callback', async (req, res) => {
    try {
        const { code, state } = req.query;

        if (!code || !state) {
            return res.status(400).send('Trūksta patvirtinimo duomenų.');
        }

        const expiresAt = verificationStates.get(state);

        if (!expiresAt || Date.now() > expiresAt) {
            verificationStates.delete(state);

            return res.status(400).send(
                'Patvirtinimo sesija negalioja. Bandykite dar kartą.'
            );
        }

        verificationStates.delete(state);

        const tokenResponse = await fetch(
            'https://discord.com/api/oauth2/token',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: new URLSearchParams({
                    client_id: DISCORD_CLIENT_ID,
                    client_secret: DISCORD_CLIENT_SECRET,
                    grant_type: 'authorization_code',
                    code,
                    redirect_uri: CALLBACK_URL
                })
            }
        );

        const tokenData = await tokenResponse.json();

        if (!tokenResponse.ok) {
            console.error('OAuth klaida:', tokenData);

            return res.status(400).send(
                'Nepavyko prisijungti prie Discord. Bandykite dar kartą.'
            );
        }

        const userResponse = await fetch(
            'https://discord.com/api/users/@me',
            {
                headers: {
                    Authorization: `Bearer ${tokenData.access_token}`
                }
            }
        );

        const user = await userResponse.json();

        if (!userResponse.ok || !user.id) {
            return res.status(400).send(
                'Nepavyko nustatyti Discord paskyros.'
            );
        }

        const guild = await client.guilds.fetch(GUILD_ID);
        const member = await guild.members.fetch(user.id).catch(() => null);

        if (!member) {
            return res.status(403).send(
                'Pirmiausia prisijunkite prie EuphoriaRP Discord serverio.'
            );
        }

        const role = await guild.roles.fetch(VERIFIED_ROLE_ID);

        if (!role) {
            throw new Error('Nerasta Patvirtintas rolė.');
        }

        await member.roles.add(role);

        console.log(`Paskyra patvirtinta: ${user.username} (${user.id})`);
                res.send(`
<!DOCTYPE html>
<html lang="lt">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Euphoria Roleplay | Patvirtinimas</title>

    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            min-height: 100vh;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 24px;
            overflow: hidden;
            font-family: Arial, sans-serif;
            color: #fff;
            background: #211526;
        }

        body::before {
            content: "";
            position: fixed;
            inset: -20px;
            background-image: url("https://cdn.discordapp.com/attachments/1572314041144057967/1583672141449142393/025815a3-4e77-4a13-a104-1cc43d53ad09.png?ex=6b273d1d&is=6b25eb9d&hm=581dc10ea35546414545cd8dec98016684fc5472fb6e937b452b9f2a09555467&");
            background-size: cover;
            background-position: center;
            filter: blur(9px) brightness(0.75);
            transform: scale(1.04);
            z-index: -2;
        }

        body::after {
            content: "";
            position: fixed;
            inset: 0;
            background: rgba(25, 12, 29, 0.18);
            z-index: -1;
        }

        .card {
            width: 100%;
            max-width: 565px;
            padding: 30px 32px 26px;
            text-align: center;
            border-radius: 27px;
            background: rgba(35, 20, 40, 0.60);
            backdrop-filter: blur(22px);
            -webkit-backdrop-filter: blur(22px);
            border: 1px solid rgba(238, 174, 231, 0.75);
            box-shadow:
                0 0 24px rgba(218, 125, 207, 0.20),
                inset 0 0 25px rgba(255, 220, 255, 0.04);
        }

        .logo {
            font-family: Georgia, serif;
            font-size: clamp(29px, 6vw, 43px);
            font-style: italic;
            letter-spacing: 2px;
            color: #f0c9ed;
            text-shadow: 0 0 15px rgba(232, 166, 225, 0.3);
        }

        .subtitle {
            margin-top: 5px;
            margin-bottom: 20px;
            font-size: 11px;
            letter-spacing: 8px;
            color: #e6b9df;
        }

        .status {
            display: inline-block;
            padding: 8px 18px;
            border-radius: 30px;
            border: 1px solid rgba(230, 169, 223, 0.75);
            color: #f1c8ed;
            background: rgba(180, 112, 174, 0.13);
            font-weight: bold;
            font-size: 13px;
            letter-spacing: 1px;
            margin-bottom: 19px;
        }

        .shield {
            font-size: 58px;
            color: #e8b3e8;
            text-shadow: 0 0 18px rgba(226, 154, 222, 0.6);
            margin-bottom: 12px;
        }

        h1 {
            font-family: Georgia, serif;
            font-size: clamp(21px, 4vw, 29px);
            font-weight: normal;
            color: #f6e2f1;
            margin-bottom: 10px;
        }

        .description {
            color: #e8d9e8;
            font-size: 14px;
            line-height: 1.6;
        }

        .verified {
            display: inline-block;
            margin: 16px 0;
            padding: 8px 19px;
            border: 1px solid rgba(224, 169, 221, 0.7);
            border-radius: 30px;
            background: rgba(183, 116, 178, 0.13);
            color: #f1c8ed;
            font-weight: bold;
            font-size: 13px;
        }

        .divider {
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 5px 0 17px;
            color: #e7b5e3;
        }

        .divider::before,
        .divider::after {
            content: "";
            flex: 1;
            height: 1px;
            background: rgba(231, 181, 227, 0.5);
        }

        .footer-text {
            font-size: 13px;
            line-height: 1.6;
            color: #e8d9e8;
            margin-bottom: 20px;
        }

        .discord-button {
            display: inline-flex;
            justify-content: center;
            align-items: center;
            gap: 13px;
            min-width: 235px;
            padding: 14px 25px;
            border-radius: 40px;
            border: 1px solid rgba(240, 182, 232, 0.85);
            background: rgba(194, 130, 191, 0.18);
            color: #f8e4f5;
            text-decoration: none;
            font-size: 14px;
            font-weight: bold;
            letter-spacing: 0.5px;
            box-shadow: 0 0 17px rgba(220, 147, 214, 0.15);
            transition: 0.25s ease;
        }

        .discord-button:hover {
            background: rgba(208, 151, 204, 0.32);
            box-shadow: 0 0 23px rgba(220, 147, 214, 0.35);
            transform: translateY(-2px);
        }

        .discord-icon {
            font-size: 19px;
        }

        @media (max-width: 480px) {
            .card {
                padding: 25px 19px;
            }

            .subtitle {
                letter-spacing: 5px;
            }

            .footer-text {
                font-size: 12px;
            }
        }
    </style>
</head>

<body>
    <main class="card">
        <div class="logo">♛ EUPHORIA</div>
        <div class="subtitle">ROLEPLAY</div>

        <div class="status">
            ✓ PASKYRA PATVIRTINTA
        </div>

        <div class="shield">♧</div>

        <h1>Sveiki atvykę į Euphoria Roleplay</h1>

        <p class="description">
            Jūsų Discord paskyra sėkmingai patvirtinta.
        </p>

        <div class="verified">
            ✓ PATVIRTINTAS
        </div>

        <div class="divider">♛</div>

        <p class="footer-text">
            Jums suteikta prieiga prie serverio.
            Galite grįžti į Discord ir pradėti savo istoriją.
        </p>

        <a
            class="discord-button"
            href="https://discord.com/channels/${GUILD_ID}"
            target="_blank"
            rel="noopener noreferrer"
        >
            <span class="discord-icon">◈</span>
            GRĮŽTI Į DISCORD
            <span>→</span>
        </a>
    </main>
</body>
</html>
        `);
        }

function isOwner(member) {
    return member.roles.cache.has(TICKET_ROLES.owner);
}

function isDeveloper(member) {
    return member.roles.cache.has(TICKET_ROLES.developer);
}

function canAccessTicket(member, ticket) {
    const allowed = TICKET_ACCESS[ticket.categoryKey] || [];
    return memberHasAnyRole(member, allowed);
}

function canManageTicket(member, ticket) {
    if (!canAccessTicket(member, ticket)) return false;
    if (isDeveloper(member)) return false;

    return true;
}

function getTicketButtons(ticket) {
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`ticket_claim:${ticket.channelId}`)
            .setLabel('Apsiimti ticket’ą')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('🙋'),

        new ButtonBuilder()
            .setCustomId(`ticket_join:${ticket.channelId}`)
            .setLabel('Prisijungti prie sprendimo')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🤝'),

        new ButtonBuilder()
            .setCustomId(`ticket_resolve:${ticket.channelId}`)
            .setLabel('Pažymėti kaip išspręstą')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),

        new ButtonBuilder()
            .setCustomId(`ticket_close:${ticket.channelId}`)
            .setLabel('Uždaryti ticket’ą')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🔒')
    );

    return [row];
}

function buildTicketInfoEmbed(ticket) {
    const category = CATEGORY_INFO[ticket.categoryKey];

    const fields = [
        {
            name: 'Bilieto numeris',
            value: `#${String(ticket.ticketNumber).padStart(4, '0')}`,
            inline: true
        },
        {
            name: 'Kategorija',
            value: category
                ? `${category.emoji} ${category.label}`
                : ticket.categoryKey,
            inline: true
        },
        {
            name: 'Sukūrė',
            value: `<@${ticket.creatorId}>`,
            inline: true
        },
        {
            name: 'Pagrindinis atsakingas',
            value: ticket.claimedBy
                ? `<@${ticket.claimedBy}>`
                : 'Dar neatsiėmė',
            inline: true
        },
        {
            name: 'Prisijungę darbuotojai',
            value: ticket.helpers.length
                ? ticket.helpers.map(id => `<@${id}>`).join(', ')
                : 'Nėra',
            inline: true
        },
        {
            name: 'Būsena',
            value: ticket.isResolved
                ? '✅ Išspręstas'
                : '🟡 Laukia sprendimo',
            inline: true
        }
    ];

    if (ticket.resolvedBy) {
        fields.push({
            name: 'Pažymėjo išspręstu',
            value: `<@${ticket.resolvedBy}> • <t:${Math.floor(ticket.resolvedAt / 1000)}:F>`
        });
    }

    if (ticket.closedBy) {
        fields.push({
            name: 'Uždarė',
            value: `<@${ticket.closedBy}> • <t:${Math.floor(ticket.closedAt / 1000)}:F>`
        });
    }

    if (ticket.resolutionDescription) {
        fields.push({
            name: 'Sprendimo aprašymas',
            value: ticket.resolutionDescription.slice(0, 1024)
        });
    }

    if (ticket.unresolvedNotes) {
        fields.push({
            name: 'Likę klausimai',
            value: ticket.unresolvedNotes.slice(0, 1024)
        });
    }

    return new EmbedBuilder()
        .setColor('#B65CE2')
        .setTitle(
            `💜 EuphoriaRP • Ticket #${String(ticket.ticketNumber).padStart(4, '0')}`
        )
        .setDescription(
            'Aprašykite savo situaciją kuo išsamiau. Komandos narys netrukus su jumis susisieks.'
        )
        .addFields(fields)
        .setFooter({
            text: 'EuphoriaRP • Pagalbos sistema'
        })
        .setTimestamp(new Date(ticket.createdAt));
}

async function updateTicketMessage(channel, ticket) {
    let message = null;

    if (ticket.messageId) {
        message = await channel.messages.fetch(ticket.messageId).catch(() => null);
    }

    if (!message) {
        const messages = await channel.messages.fetch({ limit: 50 });

        message = messages.find(item =>
            item.author.id === client.user.id &&
            item.embeds.some(embed =>
                embed.title === `💜 EuphoriaRP • Ticket #${String(ticket.ticketNumber).padStart(4, '0')}`
            )
        ) || null;
    }

    if (!message) {
        console.error(`Nerasta pagrindinė ticket #${ticket.ticketNumber} žinutė.`);
        return;
    }

    ticket.messageId = message.id;

    await message.edit({
        embeds: [buildTicketInfoEmbed(ticket)],
        components: getTicketButtons(ticket)
    });

    await saveTicketStore();
}

// Sukuria arba atnaujina bilietų pasirinkimo skydelį
async function ensureTicketPanel() {
    const channel = await client.channels.fetch(TICKET_PANEL_CHANNEL_ID);

    if (!channel || !channel.isTextBased()) {
        throw new Error('Bilietų skydelio kanalas nerastas arba netinkamas.');
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId('ticket_category_select')
        .setPlaceholder('Pasirinkite, kokio bilieto norite...')
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(
            Object.entries(CATEGORY_INFO).map(([key, info]) => ({
                label: info.label,
                value: key,
                description: info.description,
                emoji: info.emoji
            }))
        );

    const embed = new EmbedBuilder()
        .setColor('#B65CE2')
        .setTitle('💜 EuphoriaRP • Pagalba ir bilietai')
        .setDescription(
            'Sveiki atvykę į EuphoriaRP pagalbos sistemą!\n\n' +
            'Pasirinkite žemiau esančiame sąraše tinkamiausią kategoriją. ' +
            'Sukūrus bilietą, su jumis privačiai susisieks atsakinga komanda.\n\n' +
            '**Prieš kurdami bilietą:** trumpai ir aiškiai aprašykite situaciją, ' +
            'o jei reikia – pridėkite įrodymus.'
        )
        .setImage(TICKET_BANNER_URL)
        .setFooter({ text: 'EuphoriaRP • Tavo istorija prasideda čia.' });

    const row = new ActionRowBuilder().addComponents(menu);
    const messages = await channel.messages.fetch({ limit: 50 });

    const existing = messages.find(message =>
        message.author.id === client.user.id &&
        message.components.some(componentRow =>
            componentRow.components.some(component =>
                component.customId === 'ticket_category_select'
            )
        )
    );

    if (existing) {
        await existing.edit({ embeds: [embed], components: [row] });
    } else {
        await channel.send({ embeds: [embed], components: [row] });
    }

    console.log('Bilietų skydelis paruoštas.');
}

// Sukuria naują privatų bilietą
async function createTicket(interaction, categoryKey) {
    const categoryId = TICKET_CATEGORIES[categoryKey];
    const info = CATEGORY_INFO[categoryKey];

    if (!categoryId || !info) {
        return interaction.reply({
            content: 'Ši bilieto kategorija nerasta.',
            ephemeral: true
        });
    }

    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild;
    const categoryChannel = await guild.channels.fetch(categoryId).catch(() => null);

    if (!categoryChannel || categoryChannel.type !== ChannelType.GuildCategory) {
        return interaction.editReply(
            'Bilietų kategorijos kanalas nerastas. Praneškite administracijai.'
        );
    }

    const number = ticketStore.nextTicketNumber++;

    const safeName = interaction.user.username
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-')
        .replace(/-+/g, '-')
        .slice(0, 18) || 'narys';

    const channelName = `ticket-${String(number).padStart(4, '0')}-${safeName}`;
        const overwrites = [
        {
            id: guild.roles.everyone.id,
            deny: [PermissionsBitField.Flags.ViewChannel]
        },
        {
            id: interaction.user.id,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.AttachFiles,
                PermissionsBitField.Flags.EmbedLinks
            ]
        },
        {
            id: client.user.id,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.ManageChannels,
                PermissionsBitField.Flags.ManageMessages
            ]
        }
    ];

    for (const roleId of TICKET_ACCESS[categoryKey]) {
        const isDev = roleId === TICKET_ROLES.developer;

        overwrites.push({
            id: roleId,
            allow: isDev
                ? [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory,
                    PermissionsBitField.Flags.AttachFiles
                ]
                : [
                    PermissionsBitField.Flags.ViewChannel,
                    PermissionsBitField.Flags.SendMessages,
                    PermissionsBitField.Flags.ReadMessageHistory,
                    PermissionsBitField.Flags.AttachFiles,
                    PermissionsBitField.Flags.ManageMessages
                ]
        });
    }

    const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: categoryId,
        topic: `EuphoriaRP ticket #${number} • Kūrėjas: ${interaction.user.tag} (${interaction.user.id})`,
        permissionOverwrites: overwrites,
        reason: `Sukurtas EuphoriaRP ticket #${number}`
    });

    const ticket = {
        ticketNumber: number,
        channelId: channel.id,
        messageId: null,
        guildId: guild.id,
        creatorId: interaction.user.id,
        creatorTag: interaction.user.tag,
        categoryKey,
        claimedBy: null,
        helpers: [],
        isResolved: false,
        resolvedBy: null,
        resolvedAt: null,
        closedBy: null,
        closedAt: null,
        resolutionDescription: '',
        unresolvedNotes: '',
        createdAt: Date.now(),
        archived: false
    };

    ticketStore.tickets[channel.id] = ticket;
    await saveTicketStore();

    const ticketMessage = await channel.send({
        content: `<@${interaction.user.id}>`,
        embeds: [buildTicketInfoEmbed(ticket)],
        components: getTicketButtons(ticket)
    });

    ticket.messageId = ticketMessage.id;
    await saveTicketStore();

    await interaction.editReply({
        content: `💜 Jūsų bilietas sukurtas: ${channel}`
    });
}

// Bilieto uždarymas ir perkėlimas į archyvą
async function archiveTicket(
    channel,
    ticket,
    closedBy,
    resolutionDescription = '',
    unresolvedNotes = ''
) {
    const guild = channel.guild;

    ticket.closedBy = closedBy.id;
    ticket.closedAt = Date.now();
    ticket.resolutionDescription = resolutionDescription;
    ticket.unresolvedNotes = unresolvedNotes;
    ticket.archived = true;

    await channel.permissionOverwrites.set([
        {
            id: guild.roles.everyone.id,
            deny: [PermissionsBitField.Flags.ViewChannel]
        },
        {
            id: TICKET_ROLES.owner,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ManageMessages
            ]
        },
        {
            id: client.user.id,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ManageChannels,
                PermissionsBitField.Flags.ManageMessages
            ]
        }
    ]);

    await channel.setParent(TICKET_ARCHIVE_CATEGORY_ID, {
        lockPermissions: false,
        reason: `Ticket #${ticket.ticketNumber} perkeltas į archyvą`
    });

    await channel.setName(
        `archyvas-${String(ticket.ticketNumber).padStart(4, '0')}`
    );

    await saveTicketStore();

    const embed = new EmbedBuilder()
        .setColor('#777777')
        .setTitle(
            `🔒 Ticket #${String(ticket.ticketNumber).padStart(4, '0')} perkeltas į archyvą`
        )
        .setDescription(
            `Uždarė: <@${closedBy.id}>\n` +
            `Uždarymo laikas: <t:${Math.floor(ticket.closedAt / 1000)}:F>` +
            (resolutionDescription
                ? `\n\n**Sprendimo aprašymas:**\n${resolutionDescription}`
                : '\n\n**Uždarymo priežastis:** Bilietą uždarė jo kūrėjas.') +
            (unresolvedNotes
                ? `\n\n**Likę klausimai:**\n${unresolvedNotes}`
                : '')
        )
        .setFooter({
            text: 'Archyvas matomas tik serverio savininko komandai.'
        })
        .setTimestamp();

    await channel.send({
        embeds: [embed],
        components: []
    });
}

// Bilietų mygtukai, pasirinkimai ir uždarymo forma
client.on('interactionCreate', async interaction => {
    try {
        if (
            interaction.isStringSelectMenu() &&
            interaction.customId === 'ticket_category_select'
        ) {
            return await createTicket(interaction, interaction.values[0]);
        }

        if (interaction.isButton()) {
            const [action, channelId] = interaction.customId.split(':');

            if (![
                'ticket_claim',
                'ticket_join',
                'ticket_resolve',
                'ticket_close'
            ].includes(action)) {
                return;
            }

            const ticket = ticketStore.tickets[channelId];

            const opensModal =
                action === 'ticket_close' &&
                ticket &&
                ticket.creatorId !== interaction.user.id;

            if (!opensModal) {
                await interaction.deferReply({
                    ephemeral: action === 'ticket_close'
                });
            }

            const channel = await interaction.guild.channels
                .fetch(channelId)
                .catch(() => null);

            if (!channel || !ticket || ticket.archived) {
                const message = 'Šis bilietas neberastas arba jau archyvuotas.';

                return opensModal
                    ? interaction.reply({ content: message, ephemeral: true })
                    : interaction.editReply({ content: message });
            }

            const member = await interaction.guild.members.fetch(
                interaction.user.id
            );

            const allowed = canAccessTicket(member, ticket);
            const manager = canManageTicket(member, ticket);

            // Bilieto kūrėjas gali uždaryti savo bilietą.
            if (
                action === 'ticket_close' &&
                ticket.creatorId === interaction.user.id
            ) {
                await archiveTicket(channel, ticket, interaction.user);

                return interaction.editReply(
                    'Jūsų bilietas uždarytas ir perkeltas į archyvą.'
                );
            }

            if (!allowed) {
                const message = 'Neturite prieigos prie šios kategorijos bilietų.';

                return opensModal
                    ? interaction.reply({ content: message, ephemeral: true })
                    : interaction.editReply({ content: message });
            }

            if (isDeveloper(member) && action !== 'ticket_close') {
                const message =
                    'Developer gali peržiūrėti ir atsakyti tik techninių problemų bei klaidų bilietuose. Bilietų valdymo veiksmai jam neprieinami.';

                return opensModal
                    ? interaction.reply({ content: message, ephemeral: true })
                    : interaction.editReply({ content: message });
            }

            if (!manager) {
                const message = 'Neturite teisės atlikti šio veiksmo.';
                                return opensModal
                    ? interaction.reply({ content: message, ephemeral: true })
                    : interaction.editReply({ content: message });
            }

            // Pagrindinis atsakingas darbuotojas.
            if (action === 'ticket_claim') {
                if (ticket.claimedBy && ticket.claimedBy !== interaction.user.id) {
                    return interaction.editReply({
                        content: `Šį bilietą jau apsiėmė <@${ticket.claimedBy}>. Jei norite padėti, pasirinkite „Prisijungti prie sprendimo“.`
                    });
                }

                if (ticket.claimedBy === interaction.user.id) {
                    return interaction.editReply({
                        content: 'Jūs jau esate pagrindinis šio bilieto atsakingas darbuotojas.'
                    });
                }

                ticket.claimedBy = interaction.user.id;
                await saveTicketStore();
                await updateTicketMessage(channel, ticket);

                return interaction.editReply({
                    content: `🙋 <@${interaction.user.id}> apsiėmė šį bilietą.`
                });
            }

            // Kiti darbuotojai gali prisijungti prie sprendimo.
            if (action === 'ticket_join') {
                if (
                    ticket.claimedBy === interaction.user.id ||
                    ticket.helpers.includes(interaction.user.id)
                ) {
                    return interaction.editReply({
                        content: 'Jūs jau esate įtrauktas į šio bilieto sprendimą.'
                    });
                }

                ticket.helpers.push(interaction.user.id);
                await saveTicketStore();
                await updateTicketMessage(channel, ticket);

                return interaction.editReply({
                    content: `🤝 <@${interaction.user.id}> prisijungė prie bilieto sprendimo.`
                });
            }

            // Bilieto pažymėjimas kaip išspręsto.
            if (action === 'ticket_resolve') {
                if (ticket.isResolved) {
                    return interaction.editReply({
                        content: 'Šis bilietas jau pažymėtas kaip išspręstas.'
                    });
                }

                ticket.isResolved = true;
                ticket.resolvedBy = interaction.user.id;
                ticket.resolvedAt = Date.now();

                await saveTicketStore();
                await updateTicketMessage(channel, ticket);

                return interaction.editReply({
                    content: `✅ Bilietą kaip išspręstą pažymėjo <@${interaction.user.id}>.`
                });
            }

            // Darbuotojo atliekamas bilieto uždarymas.
            if (action === 'ticket_close') {
                if (!ticket.isResolved) {
                    return interaction.reply({
                        content: 'Prieš uždarydami bilietą, pirmiausia pažymėkite jį kaip išspręstą.',
                        ephemeral: true
                    });
                }

                const modal = new ModalBuilder()
                    .setCustomId(`ticket_close_modal:${channelId}`)
                    .setTitle('Bilieto uždarymas');

                const resolution = new TextInputBuilder()
                    .setCustomId('resolution_description')
                    .setLabel('Sprendimo aprašymas')
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(true)
                    .setMaxLength(1000)
                    .setPlaceholder('Aprašykite, kaip buvo išspręsta situacija...');

                const unresolved = new TextInputBuilder()
                    .setCustomId('unresolved_notes')
                    .setLabel('Likę neišspręsti klausimai (nebūtina)')
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(false)
                    .setMaxLength(1000)
                    .setPlaceholder('Jei viskas išspręsta, palikite tuščią.');

                modal.addComponents(
                    new ActionRowBuilder().addComponents(resolution),
                    new ActionRowBuilder().addComponents(unresolved)
                );

                return interaction.showModal(modal);
            }
        }

        // Bilieto uždarymo formos pateikimas.
        if (
            interaction.isModalSubmit() &&
            interaction.customId.startsWith('ticket_close_modal:')
        ) {
            await interaction.deferReply({ ephemeral: true });

            const channelId = interaction.customId.split(':')[1];

            const channel = await interaction.guild.channels
                .fetch(channelId)
                .catch(() => null);

            const ticket = ticketStore.tickets[channelId];

            if (!channel || !ticket || ticket.archived) {
                return interaction.editReply(
                    'Bilietas neberastas arba jau archyvuotas.'
                );
            }

            const member = await interaction.guild.members.fetch(
                interaction.user.id
            );

            if (!canManageTicket(member, ticket)) {
                return interaction.editReply(
                    'Neturite teisės uždaryti šio bilieto.'
                );
            }

            const resolution = interaction.fields
                .getTextInputValue('resolution_description')
                .trim();

            const unresolved = interaction.fields
                .getTextInputValue('unresolved_notes')
                .trim();

            if (!resolution) {
                return interaction.editReply(
                    'Sprendimo aprašymas privalomas. Bilietas neuždarytas.'
                );
            }

            await archiveTicket(
                channel,
                ticket,
                interaction.user,
                resolution,
                unresolved
            );

            return interaction.editReply(
                'Bilietas uždarytas ir perkeltas į archyvą.'
            );
        }
    } catch (error) {
        console.error('Bilietų sistemos klaida:', error);

        if (interaction.isRepliable()) {
            const errorMessage =
                'Įvyko klaida atliekant veiksmą. Patikrinkite boto teises arba susisiekite su savininku.';

            if (interaction.deferred) {
                await interaction.editReply({
                    content: errorMessage
                }).catch(() => {});
            } else if (!interaction.replied) {
                await interaction.reply({
                    content: errorMessage,
                    ephemeral: true
                }).catch(() => {});
            }
        }
    }
});

// Patvirtinimo ir bilietų skydelių paskelbimas / atnaujinimas
client.once('ready', async () => {
    console.log(`EuphoriaRP botas prisijungė kaip ${client.user.tag}`);

    try {
        const channel = await client.channels.fetch(VERIFY_CHANNEL_ID);

        if (!channel || !channel.isTextBased()) {
            throw new Error('Patvirtinimo kanalas nerastas.');
        }

        const messages = await channel.messages.fetch({ limit: 50 });

        const existingMessage = messages.find(message =>
            message.author.id === client.user.id &&
            message.components.some(row =>
                row.components.some(component => component.url === VERIFY_URL)
            )
        );

        const embed = new EmbedBuilder()
            .setColor('#B65CE2')
            .setTitle('🛡️ Paskyros patvirtinimas')
            .setDescription(
                'Sveiki atvykę į **EuphoriaRP**! 💜\n\n' +
                'Norėdami gauti prieigą prie serverio kanalų, patvirtinkite savo Discord paskyrą.\n\n' +
                'Paspauskite žemiau esantį mygtuką ir prisijunkite per Discord.\n\n' +
                '💜 Sėkmingai patvirtinta paskyra automatiškai gaus **Patvirtintas** rolę.\n\n' +
                'Jaunesnės nei 30 dienų paskyros arba paskyros su rizikos požymiais gali būti papildomai peržiūrėtos komandos.'
            )
            .setImage(VERIFY_IMAGE_URL)
            .setFooter({
                text: 'EuphoriaRP • Tavo istorija prasideda čia.'
            });

        const button = new ButtonBuilder()
            .setLabel('Pasitvirtinti')
            .setStyle(ButtonStyle.Link)
            .setURL(VERIFY_URL);

        const row = new ActionRowBuilder().addComponents(button);

        if (existingMessage) {
            await existingMessage.edit({
                embeds: [embed],
                components: [row]
            });

            console.log('Sena patvirtinimo žinutė atnaujinta!');
        } else {
            await channel.send({
                embeds: [embed],
                components: [row]
            });

            console.log('Nauja patvirtinimo žinutė paskelbta!');
        }

        console.log('Patvirtinimo žinutė sėkmingai paskelbta.');
    } catch (error) {
        console.error(
            'Nepavyko paskelbti patvirtinimo žinutės:',
            error
        );
    }

    try {
        await ensureTicketPanel();
    } catch (error) {
        console.error(
            'Nepavyko paruošti bilietų skydelio:',
            error
        );
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`EuphoriaRP interneto dalis veikia per ${PORT} prievadą.`);
});

// Prisijungiame prie Discord boto.
client.login(DISCORD_TOKEN).catch(error => {
    console.error('Nepavyko prisijungti prie Discord boto:', error);
    process.exit(1);
});
