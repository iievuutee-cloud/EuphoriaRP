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

        const userResponse = await fetch('https://discord.com/api/users/@me', {
            headers: {
                Authorization: `Bearer ${tokenData.access_token}`
            }
        });

        const user = await userResponse.json();

        if (!userResponse.ok || !user.id) {
            return res.status(400).send('Nepavyko nustatyti Discord paskyros.');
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
    <meta name="theme-color" content="#24182a">
    <title>Euphoria Roleplay | Patvirtinimas</title>
    <style>
        * { box-sizing: border-box; }
        html, body { min-height: 100%; }
        body {
            min-height: 100vh;
            margin: 0;
            padding: 28px;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow-x: hidden;
            font-family: Arial, Helvetica, sans-serif;
            color: #f7eaf5;
            background: #211726;
            position: relative;
        }
        body::before {
            content: "";
            position: fixed;
            inset: -18px;
            z-index: -2;
            background-image: url("https://cdn.discordapp.com/attachments/1572314041144057967/1583672141449142393/025815a3-4e77-4a13-a104-1cc43d53ad09.png?ex=6b273d1d&is=6b25eb9d&hm=581dc10ea35546414545cd8dec98016684fc5472fb6e937b452b9f2a09555467&");
            background-size: cover;
            background-position: center;
            filter: blur(9px) brightness(0.72);
            transform: scale(1.04);
        }
        body::after {
            content: "";
            position: fixed;
            inset: 0;
            z-index: -1;
            background: rgba(31, 18, 35, 0.20);
        }
        .card {
            width: min(100%, 565px);
            padding: 27px 30px 25px;
            text-align: center;
            border: 1px solid rgba(238, 190, 231, 0.78);
            border-radius: 27px;
            background: rgba(37, 24, 42, 0.58);
            -webkit-backdrop-filter: blur(22px);
            backdrop-filter: blur(22px);
            box-shadow: 0 0 28px rgba(211, 145, 203, 0.18), inset 0 0 24px rgba(255,255,255,0.035);
        }
        .logo {
            color: #f0cce9;
            font-family: Georgia, 'Times New Roman', serif;
            font-size: clamp(30px, 6vw, 43px);
            font-style: italic;
            letter-spacing: 2px;
            line-height: 1.15;
            text-shadow: 0 0 16px rgba(232, 174, 224, 0.25);
        }
        .subtitle {
            margin: 5px 0 19px;
            color: #e8c1e2;
            font-size: 11px;
            letter-spacing: 8px;
        }
        .status, .verified {
            display: inline-block;
            border: 1px solid rgba(235, 184, 228, 0.72);
            border-radius: 999px;
            background: rgba(198, 139, 191, 0.14);
            color: #f2d5ee;
            font-weight: 700;
        }
        .status {
            margin-bottom: 17px;
            padding: 8px 17px;
            font-size: 12px;
            letter-spacing: 0.6px;
        }
        .shield {
            margin: 0 0 8px;
            color: #e9bde5;
            font-size: 56px;
            line-height: 1.1;
            text-shadow: 0 0 19px rgba(229, 169, 224, 0.48);
        }
        h1 {
            margin: 0 0 10px;
            color: #f7e5f3;
            font-family: Georgia, 'Times New Roman', serif;
            font-size: clamp(21px, 4vw, 28px);
            font-weight: 600;
            line-height: 1.25;
        }
        .description {
            margin: 0;
            color: #eaddea;
            font-size: 14px;
            line-height: 1.6;
        }
        .verified {
            margin: 15px 0;
            padding: 8px 18px;
            font-size: 12px;
        }
        .divider {
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 4px 0 15px;
            color: #e8bde3;
        }
        .divider::before, .divider::after {
            content: "";
            flex: 1;
            height: 1px;
            background: rgba(232, 189, 227, 0.48);
        }
        .footer-text {
            margin: 0 0 19px;
            color: #eaddea;
            font-size: 13px;
            line-height: 1.6;
        }
        .discord-button {
            display: inline-flex;
            min-width: 235px;
            align-items: center;
            justify-content: center;
            gap: 12px;
            padding: 13px 22px;
            border: 1px solid rgba(239, 190, 231, 0.82);
            border-radius: 999px;
            background: rgba(197, 139, 192, 0.19);
            color: #faeafa;
            font-size: 13px;
            font-weight: 700;
            letter-spacing: 0.4px;
            text-decoration: none;
            box-shadow: 0 0 17px rgba(220, 159, 213, 0.14);
            transition: background 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
        }
        .discord-button:hover {
            background: rgba(207, 155, 202, 0.30);
            box-shadow: 0 0 22px rgba(220, 159, 213, 0.28);
            transform: translateY(-1px);
        }
        .discord-icon { font-size: 18px; }
        @media (max-width: 520px) {
            body { padding: 18px; }
            .card { padding: 24px 19px 22px; border-radius: 22px; }
            .subtitle { letter-spacing: 6px; }
            .footer-text { font-size: 12px; }
        }
        @media (prefers-reduced-motion: reduce) {
            .discord-button { transition: none; }
        }
    </style>
</head>
<body>
    <main class="card">
        <div class="logo">♛ EUPHORIA</div>
        <div class="subtitle">ROLEPLAY</div>
        <div class="status">✓ PASKYRA PATVIRTINTA</div>
        <div class="shield" aria-hidden="true">♧</div>
        <h1>Sveiki atvykę į Euphoria Roleplay</h1>
        <p class="description">Jūsų Discord paskyra sėkmingai patvirtinta.</p>
        <div class="verified">✓ PATVIRTINTAS</div>
        <div class="divider" aria-hidden="true">♛</div>
        <p class="footer-text">Jums suteikta prieiga prie serverio. Galite grįžti į Discord ir pradėti savo istoriją.</p>
        <a class="discord-button" href="https://discord.com/channels/${GUILD_ID}" target="_blank" rel="noopener noreferrer">
            <span class="discord-icon" aria-hidden="true">◈</span>
            <span>GRĮŽTI Į DISCORD</span>
            <span aria-hidden="true">→</span>
        </a>
    </main>
</body>
</html>
        `);
    } catch (error) {
        console.error('Patvirtinimo klaida:', error);

        res.status(500).send(
            'Įvyko klaida patvirtinant paskyrą. Susisiekite su administracija.'
        );
    }
});

// Naujo nario prisijungimo pranešimas
client.on('guildMemberAdd', async member => {
    try {
        const channel = await member.guild.channels
            .fetch(JOIN_LOG_CHANNEL_ID)
            .catch(() => null);

        if (!channel || !channel.isTextBased()) return;

        const accountCreated = Math.floor(
            member.user.createdTimestamp / 1000
        );

        const joinedAt = Math.floor(Date.now() / 1000);

        const embed = new EmbedBuilder()
            .setColor('#B65CE2')
            .setTitle('💜 Naujas narys prisijungė!')
            .setThumbnail(member.user.displayAvatarURL())
            .setDescription(`Sveiki atvykę į EuphoriaRP, ${member}!`)
            .addFields(
                {
                    name: 'Discord paskyra sukurta',
                    value: `<t:${accountCreated}:D>`,
                    inline: true
                },
                {
                    name: 'Prisijungė prie serverio',
                    value: `<t:${joinedAt}:F>`,
                    inline: true
                },
                {
                    name: 'Nario ID',
                    value: member.id
                }
            )
            .setFooter({
                text: 'EuphoriaRP • Narių registracija'
            })
            .setTimestamp();

        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('Nario prisijungimo pranešimo klaida:', error);
    }
});

function memberHasAnyRole(member, roleIds) {
    return roleIds.some(roleId => member.roles.cache.has(roleId));
    }

function memberHasAnyRole(member, roleIds) {
    return roleIds.some(roleId => member.roles.cache.has(roleId));
}

function canManageTicket(member, ticket) {
    if (!member || !ticket) return false;

    const allowedRoles = TICKET_ACCESS[ticket.category] || [];

    return memberHasAnyRole(member, allowedRoles);
}

function canCloseTicket(member) {
    return memberHasAnyRole(member, [
        TICKET_ROLES.owner,
        TICKET_ROLES.teamLead,
        TICKET_ROLES.seniorAdmin,
        TICKET_ROLES.admin
    ]);
}

function getTicketNumber() {
    const number = ticketStore.nextTicketNumber;

    ticketStore.nextTicketNumber += 1;

    return number;
}

function getTicketData(channelId) {
    return ticketStore.tickets[channelId] || null;
}

function createTicketEmbed(ticket) {
    const category = CATEGORY_INFO[ticket.category] || {
        label: ticket.category,
        emoji: '🎫',
        description: 'Pagalbos bilietas.'
    };

    return new EmbedBuilder()
        .setColor('#B65CE2')
        .setTitle(`${category.emoji} ${category.label}`)
        .setDescription(category.description)
        .addFields(
            {
                name: 'Bilieto numeris',
                value: `#${ticket.number}`,
                inline: true
            },
            {
                name: 'Sukūrė',
                value: `<@${ticket.userId}>`,
                inline: true
            },
            {
                name: 'Būsena',
                value: ticket.claimedBy
                    ? `Perėmė <@${ticket.claimedBy}>`
                    : 'Laukiama administracijos',
                inline: false
            }
        )
        .setFooter({
            text: 'EuphoriaRP • Pagalbos sistema'
        })
        .setTimestamp();
}

function createTicketButtons(ticket) {
    const claimButton = new ButtonBuilder()
        .setCustomId('ticket_claim')
        .setLabel('Perimti bilietą')
        .setEmoji('📌')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(Boolean(ticket.claimedBy));

    const joinButton = new ButtonBuilder()
        .setCustomId('ticket_join')
        .setLabel('Prisijungti')
        .setEmoji('➕')
        .setStyle(ButtonStyle.Secondary);

    const resolveButton = new ButtonBuilder()
        .setCustomId('ticket_resolve')
        .setLabel('Išspręsta')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success);

    const closeButton = new ButtonBuilder()
        .setCustomId('ticket_close')
        .setLabel('Uždaryti')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger);

    return new ActionRowBuilder().addComponents(
        claimButton,
        joinButton,
        resolveButton,
        closeButton
    );
}

function createTicketPanel() {
    const embed = new EmbedBuilder()
        .setColor('#B65CE2')
        .setTitle('💜 EuphoriaRP | Pagalbos centras')
        .setDescription(
            'Sveiki atvykę į EuphoriaRP pagalbos centrą!\n\n' +
            'Pasirinkite tinkamą kategoriją ir sukurkite bilietą. ' +
            'Administracija su jumis susisieks kuo greičiau.\n\n' +
            '📌 **Svarbu:** vienu metu kurkite tik vieną bilietą.'
        )
        .setImage(TICKET_BANNER_URL)
        .setFooter({
            text: 'EuphoriaRP • Pagalbos sistema'
        });

    const select = new StringSelectMenuBuilder()
        .setCustomId('ticket_create')
        .setPlaceholder('Pasirinkite bilieto kategoriją...')
        .addOptions(
            Object.entries(CATEGORY_INFO).map(([key, info]) => ({
                label: info.label,
                description: info.description,
                value: key,
                emoji: info.emoji
            }))
        );

    return {
        embeds: [embed],
        components: [
            new ActionRowBuilder().addComponents(select)
        ]
    };
}

async function createTicket(interaction, categoryKey) {
    const categoryInfo = CATEGORY_INFO[categoryKey];

    if (!categoryInfo) {
        return interaction.reply({
            content: 'Pasirinkta netinkama kategorija.',
            ephemeral: true
        });
    }

    const existingTicket = Object.entries(ticketStore.tickets)
        .find(([channelId, ticket]) =>
            ticket.userId === interaction.user.id &&
            ticket.status === 'open'
        );

    if (existingTicket) {
        return interaction.reply({
            content: `Jau turite atidarytą bilietą: <#${existingTicket[0]}>`,
            ephemeral: true
        });
    }

    const guild = interaction.guild;
    const number = getTicketNumber();

    const channelName =
        `${categoryKey}-${String(number).padStart(4, '0')}`;
        const overwrites = [
        {
            id: guild.id,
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

    const staffRoles = TICKET_ACCESS[categoryKey] || [];

    for (const roleId of staffRoles) {
        overwrites.push({
            id: roleId,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.AttachFiles,
                PermissionsBitField.Flags.EmbedLinks
            ]
        });
    }

    const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: TICKET_CATEGORIES[categoryKey],
        permissionOverwrites: overwrites,
        reason: `Bilietą sukūrė ${interaction.user.tag}`
    });

    const ticket = {
        number,
        channelId: channel.id,
        userId: interaction.user.id,
        category: categoryKey,
        status: 'open',
        claimedBy: null,
        createdAt: Date.now(),
        resolvedAt: null,
        closedAt: null
    };

    ticketStore.tickets[channel.id] = ticket;
    await saveTicketStore();

    const embed = createTicketEmbed(ticket);

    await channel.send({
        content: `<@${interaction.user.id}>`,
        embeds: [embed],
        components: [createTicketButtons(ticket)]
    });

    await interaction.reply({
        content: `✅ Jūsų bilietas sukurtas: ${channel}`,
        ephemeral: true
    });
}

async function archiveTicket(channel, ticket, closedBy, resolution) {
    const guild = channel.guild;

    ticket.status = 'closed';
    ticket.closedAt = Date.now();
    ticket.closedBy = closedBy.id;
    ticket.resolution = resolution;

    await saveTicketStore();

    const archiveCategory = await guild.channels
        .fetch(TICKET_ARCHIVE_CATEGORY_ID)
        .catch(() => null);

    if (archiveCategory) {
        await channel.setParent(archiveCategory.id, {
            lockPermissions: false,
            reason: 'Bilietas uždarytas'
        });
    }

    await channel.permissionOverwrites.set([
        {
            id: guild.id,
            deny: [PermissionsBitField.Flags.ViewChannel]
        },
        {
            id: client.user.id,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.SendMessages,
                PermissionsBitField.Flags.ReadMessageHistory,
                PermissionsBitField.Flags.ManageChannels
            ]
        },
        {
            id: TICKET_ROLES.owner,
            allow: [
                PermissionsBitField.Flags.ViewChannel,
                PermissionsBitField.Flags.ReadMessageHistory
            ]
        }
    ]);

    const embed = new EmbedBuilder()
        .setColor('#777777')
        .setTitle('🔒 Bilietas uždarytas')
        .setDescription(
            `Bilietą uždarė <@${closedBy.id}>.\n\n` +
            `**Sprendimas:**\n${resolution || 'Nenurodytas.'}`
        )
        .setTimestamp();

    await channel.send({ embeds: [embed] });
}

async function handleTicketButton(interaction) {
    const ticket = getTicketData(interaction.channelId);

    if (!ticket) {
        return interaction.reply({
            content: 'Šis bilietas nerastas sistemoje.',
            ephemeral: true
        });
    }

    if (ticket.status !== 'open') {
        return interaction.reply({
            content: 'Šis bilietas jau uždarytas.',
            ephemeral: true
        });
    }

    const member = interaction.member;

    const allowed = canManageTicket(member, ticket);

    if (!allowed) {
        return interaction.reply({
            content: 'Neturite teisės atlikti šio veiksmo.',
            ephemeral: true
        });
    }

    if (interaction.customId === 'ticket_claim') {
        if (ticket.claimedBy) {
            return interaction.reply({
                content: `Bilietą jau perėmė <@${ticket.claimedBy}>.`,
                ephemeral: true
            });
        }

        ticket.claimedBy = interaction.user.id;
        await saveTicketStore();

        await interaction.update({
            embeds: [createTicketEmbed(ticket)],
            components: [createTicketButtons(ticket)]
        });

        await interaction.channel.send(
            `📌 Bilietą perėmė <@${interaction.user.id}>.`
        );

        return;
    }

    if (interaction.customId === 'ticket_join') {
        await interaction.channel.permissionOverwrites.edit(
            interaction.user.id,
            {
                ViewChannel: true,
                SendMessages: true,
                ReadMessageHistory: true
            }
        );

        return interaction.reply({
            content: 'Prisijungėte prie bilieto.',
            ephemeral: true
        });
    }

    if (interaction.customId === 'ticket_resolve') {
        const modal = new ModalBuilder()
            .setCustomId('ticket_resolve_modal')
            .setTitle('Bilieto sprendimas');

        const resolutionInput = new TextInputBuilder()
            .setCustomId('ticket_resolution')
            .setLabel('Aprašykite, kaip išspręsta problema')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000);

        modal.addComponents(
            new ActionRowBuilder().addComponents(resolutionInput)
        );

        return interaction.showModal(modal);
    }

    if (interaction.customId === 'ticket_close') {
        const modal = new ModalBuilder()
            .setCustomId('ticket_close_modal')
            .setTitle('Bilieto uždarymas');

        const resolutionInput = new TextInputBuilder()
            .setCustomId('ticket_resolution')
            .setLabel('Uždarymo priežastis / sprendimas')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(1000);

        modal.addComponents(
            new ActionRowBuilder().addComponents(resolutionInput)
        );

        return interaction.showModal(modal);
    }
}
async function handleTicketModal(interaction) {
    const ticket = getTicketData(interaction.channelId);

    if (!ticket) {
        return interaction.reply({
            content: 'Šis bilietas nerastas sistemoje.',
            ephemeral: true
        });
    }

    if (ticket.status !== 'open') {
        return interaction.reply({
            content: 'Šis bilietas jau uždarytas.',
            ephemeral: true
        });
    }

    const resolution = interaction.fields.getTextInputValue(
        'ticket_resolution'
    );

    if (
        interaction.customId === 'ticket_resolve_modal' ||
        interaction.customId === 'ticket_close_modal'
    ) {
        await archiveTicket(
            interaction.channel,
            ticket,
            interaction.user,
            resolution
        );

        return interaction.reply({
            content: '✅ Bilietas sėkmingai uždarytas ir perkeltas į archyvą.',
            ephemeral: true
        });
    }
}

// Pagrindiniai Discord interakcijų įvykiai
client.on('interactionCreate', async interaction => {
    try {
        if (interaction.isStringSelectMenu()) {
            if (interaction.customId === 'ticket_create') {
                const categoryKey = interaction.values[0];

                return await createTicket(
                    interaction,
                    categoryKey
                );
            }
        }

        if (interaction.isButton()) {
            if (
                interaction.customId.startsWith('ticket_')
            ) {
                return await handleTicketButton(interaction);
            }
        }

        if (interaction.isModalSubmit()) {
            if (
                interaction.customId === 'ticket_resolve_modal' ||
                interaction.customId === 'ticket_close_modal'
            ) {
                return await handleTicketModal(interaction);
            }
        }
    } catch (error) {
        console.error('Interakcijos klaida:', error);

        const message = 'Įvyko klaida. Bandykite dar kartą arba susisiekite su administracija.';

        if (interaction.replied || interaction.deferred) {
            await interaction.followUp({
                content: message,
                ephemeral: true
            }).catch(() => {});
        } else {
            await interaction.reply({
                content: message,
                ephemeral: true
            }).catch(() => {});
        }
    }
});

// Patvirtinimo panelės sukūrimas
async function setupVerificationPanel() {
    try {
        const channel = await client.channels
            .fetch(VERIFY_CHANNEL_ID)
            .catch(() => null);

        if (!channel || !channel.isTextBased()) {
            console.error('Nerastas patvirtinimo kanalas.');
            return;
        }

        const embed = new EmbedBuilder()
            .setColor('#B65CE2')
            .setTitle('💜 EuphoriaRP | Paskyros patvirtinimas')
            .setDescription(
                'Norėdami gauti prieigą prie serverio, patvirtinkite savo Discord paskyrą.\n\n' +
                'Paspaudę mygtuką būsite nukreipti į Discord paskyros patvirtinimą.'
            )
            .setImage(VERIFY_IMAGE_URL)
            .setFooter({
                text: 'EuphoriaRP • Paskyros apsauga'
            });

        const button = new ButtonBuilder()
            .setLabel('Patvirtinti paskyrą')
            .setEmoji('🔐')
            .setStyle(ButtonStyle.Link)
            .setURL(VERIFY_URL);

        await channel.send({
            embeds: [embed],
            components: [
                new ActionRowBuilder().addComponents(button)
            ]
        });

        console.log('Patvirtinimo panelė paruošta.');
    } catch (error) {
        console.error('Patvirtinimo panelės klaida:', error);
    }
}

// Bilietų panelės sukūrimas
async function setupTicketPanel() {
    try {
        const channel = await client.channels
            .fetch(TICKET_PANEL_CHANNEL_ID)
            .catch(() => null);

        if (!channel || !channel.isTextBased()) {
            console.error('Nerastas bilietų kanalas.');
            return;
        }

        await channel.send(createTicketPanel());

        console.log('Bilietų panelė paruošta.');
    } catch (error) {
        console.error('Bilietų panelės klaida:', error);
    }
}

// Botui pasileidus
client.once('ready', async () => {
    console.log(`Prisijungta kaip ${client.user.tag}`);

    await setupVerificationPanel();
    await setupTicketPanel();
});

// Express serverio paleidimas
app.listen(PORT, () => {
    console.log(`EuphoriaRP web serveris veikia per portą ${PORT}`);
});

// Discord bot prisijungimas
client.login(DISCORD_TOKEN).catch(error => {
    console.error('Nepavyko paleisti Discord boto:', error);
    process.exit(1);
});
