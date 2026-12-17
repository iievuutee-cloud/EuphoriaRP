require('dotenv').config();

const express = require('express');
const crypto = require('crypto');

const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ButtonBuilder,
    ButtonStyle,
    ActionRowBuilder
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

const requiredVariables = [
    'DISCORD_TOKEN',
    'DISCORD_CLIENT_ID',
    'DISCORD_CLIENT_SECRET',
    'GUILD_ID',
    'VERIFIED_ROLE_ID',
    'VERIFY_CHANNEL_ID',
    'CALLBACK_URL'
];

const missingVariables = requiredVariables.filter(
    name => !process.env[name]
);

if (missingVariables.length) {
    console.error('Trūksta nustatymų:', missingVariables.join(', '));
    process.exit(1);
}

const VERIFY_URL = `${new URL(CALLBACK_URL).origin}/verify`;

const IMAGE_URL =
    'https://cdn.discordapp.com/attachments/1572314041144057967/1583168790479511573/f0fdc113-f85d-4325-82e1-8ca59c078170.png';

// Discord botas

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

// OAuth patvirtinimo būsenos

const verificationStates = new Map();

app.get('/health', (req, res) => {
    res.send('EuphoriaRP veikia!');
});

// Patvirtinimo pradžia

app.get('/verify', (req, res) => {
    const state = crypto.randomUUID();

    verificationStates.set(state, Date.now() + 10 * 60 * 1000);

    const params = new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        redirect_uri: CALLBACK_URL,
        response_type: 'code',
        scope: 'identify',
        state: state
    });

    res.redirect(
        `https://discord.com/oauth2/authorize?${params.toString()}`
    );
});

// Discord OAuth2 atsakymas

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

        // Gauname Discord prieigos žetoną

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
                    code: code,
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

        // Gauname Discord vartotoją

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

        // Patikriname, ar vartotojas yra mūsų serveryje

        const guild = await client.guilds.fetch(GUILD_ID);

        const member = await guild.members.fetch(user.id).catch(() => null);

        if (!member) {
            return res.status(403).send(
                'Pirmiausia prisijunkite prie EuphoriaRP Discord serverio.'
            );
        }

        // Suteikiame patvirtinto nario rolę

        const role = await guild.roles.fetch(VERIFIED_ROLE_ID);

        if (!role) {
            throw new Error('Nerasta Patvirtintas rolė.');
        }

        await member.roles.add(role);

        console.log(
            `Paskyra patvirtinta: ${user.username} (${user.id})`
        );

        res.send(`
            <!DOCTYPE html>
            <html lang="lt">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <title>EuphoriaRP | Patvirtinimas</title>
                <style>
                    body {
                        background: #100b18;
                        color: white;
                        font-family: Arial, sans-serif;
                        text-align: center;
                        padding: 70px 20px;
                    }
                    .box {
                        max-width: 500px;
                        margin: auto;
                        padding: 35px;
                        background: #1d1428;
                        border: 1px solid #a832df;
                        border-radius: 18px;
                    }
                    h1 { color: #d65aff; }
                    p { line-height: 1.6; }
                </style>
            </head>
            <body>
                <div class="box">
                    <h1>💜 EuphoriaRP</h1>
                    <h2>Paskyra sėkmingai patvirtinta!</h2>
                    <p>Sveikiname! Jums suteikta <b>Patvirtintas</b> rolė.</p>
                    <p>Galite grįžti į Discord serverį.</p>
                </div>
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

client.on('guildMemberAdd', async (member) => {
    const channelId = '1583101422533218355';

    const channel = await member.guild.channels
        .fetch(channelId)
        .catch(() => null);

    if (!channel) return;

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
});

// Patvirtinimo žinutės paskelbimas

client.once('ready', async () => {
    console.log(
        `EuphoriaRP APP prisijungė kaip ${client.user.tag}!`
    );

    try {
        const channel = await client.channels.fetch(VERIFY_CHANNEL_ID);

        if (!channel || !channel.isTextBased()) {
            throw new Error('Patvirtinimo kanalas nerastas.');
        }

        const messages = await channel.messages.fetch({ limit: 50 });

        const existingMessage = messages.find(message =>
            message.author.id === client.user.id &&
            message.components.some(row =>
                row.components.some(component =>
                    component.url === VERIFY_URL
                )
            )
        );

      

        const embed = new EmbedBuilder()
            .setColor('#B65CE2')
            .setTitle('🛡️ Paskyros patvirtinimas')
            .setDescription(
                'Sveiki atvykę į **EuphoriaRP**! 💜\n\n' +
                'Norėdami gauti prieigą prie serverio kanalų, ' +
                'patvirtinkite savo Discord paskyrą.\n\n' +
                'Paspauskite žemiau esantį mygtuką ir prisijunkite per Discord.\n\n' +
                '💜 Sėkmingai patvirtinta paskyra automatiškai gaus ' +
                '**Patvirtintas** rolę.\n\n' +
                'Jaunesnės nei 30 dienų paskyros arba paskyros su ' +
                'rizikos požymiais gali būti papildomai peržiūrėtos komandos.'
            )
            .setImage(IMAGE_URL)
            .setFooter({
                text: 'EuphoriaRP • Tavo istorija prasideda čia.'
            });

        const button = new ButtonBuilder()
            .setLabel('Pasitvirtinti')
            .setStyle(ButtonStyle.Link)
            .setURL(VERIFY_URL);

        const row = new ActionRowBuilder()
            .addComponents(button);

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
});

// Paleidžiame serverį ir Discord botą

app.listen(PORT, '0.0.0.0', () => {
    console.log(`EuphoriaRP interneto dalis veikia per ${PORT} prievadą.`);
});

client.login(DISCORD_TOKEN);
