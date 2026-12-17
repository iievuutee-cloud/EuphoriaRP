
require('dotenv').config();

const express = require('express');
const {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    Events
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

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

// Laikinai saugomi vienkartiniai patvirtinimo kodai.
const pendingStates = new Map();

const verifyUrl =
    'https://euphoriarp-production.up.railway.app/verify';

app.get('/health', (req, res) => {
    res.send('EuphoriaRP veikia!');
});

// Paspaudus mygtuką sukuriamas unikalus patvirtinimo kodas.
app.get('/verify', (req, res) => {
    const state = require('crypto').randomBytes(24).toString('hex');

    pendingStates.set(state, Date.now() + 10 * 60 * 1000);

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

// Discord grąžina narį į šį adresą po autorizacijos.
app.get('/auth/discord/callback', async (req, res) => {
    try {
        const { code, state, error } = req.query;

        if (error) {
            return res.send('Patvirtinimas buvo atšauktas. Galite bandyti dar kartą.');
        }

        if (!code || !state || !pendingStates.has(state)) {
            return res.status(400).send('Patvirtinimo nuoroda netinkama arba pasibaigė.');
        }

        const expiresAt = pendingStates.get(state);
        pendingStates.delete(state);

        if (Date.now() > expiresAt) {
            return res.status(400).send('Patvirtinimo laikas baigėsi. Bandykite dar kartą.');
        }

        // Gauname Discord prieigos žetoną.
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

        if (!tokenResponse.ok || !tokenData.access_token) {
            console.error('OAuth klaida:', tokenData);
            return res.status(400).send('Nepavyko patvirtinti Discord paskyros. Bandykite dar kartą.');
        }

        // Nustatome, kuri Discord paskyra patvirtinama.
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
            return res.status(400).send('Nepavyko nustatyti Discord paskyros.');
        }

        // Patikriname, ar žmogus jau yra mūsų serveryje.
        const guild = await client.guilds.fetch(GUILD_ID);
        const member = await guild.members.fetch(user.id).catch(() => null);

        if (!member) {
            return res.status(403).send(
                'Pirmiausia prisijunkite prie EuphoriaRP Discord serverio, tada bandykite dar kartą.'
            );
        }

        // Suteikiame patvirtinto nario rolę.
        await member.roles.add(VERIFIED_ROLE_ID);

        console.log(`Patvirtintas narys: ${user.username} (${user.id})`);

        res.send(`
            <!DOCTYPE html>
            <html lang="lt">
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <title>EuphoriaRP • Patvirtinta</title>
                <style>
                    body {
                        background: #100b18;
                        color: white;
                        font-family: Arial, sans-serif;
                        display: flex;
                        justify-content: center;
                        align-items: center;
                        min-height: 100vh;
                        margin: 0;
                        text-align: center;
                    }
                    .box {
                        background: #21152e;
                        border: 1px solid #9b50d0;
                        border-radius: 18px;
                        padding: 35px;
                        max-width: 420px;
                        margin: 20px;
                    }
                    h1 { color: #c77aff; }
                    p { line-height: 1.6; }
                </style>
            </head>
            <body>
                <div class="box">
                    <h1>💜 Paskyra patvirtinta!</h1>
                    <p>Sveikiname prisijungus prie EuphoriaRP.</p>
                    <p>Jums automatiškai suteikta rolė <b>Patvirtintas</b>.</p>
                    <p>Galite grįžti į Discord serverį.</p>
                </div>
            </body>
            </html>
        `);

    } catch (error) {
        console.error('Patvirtinimo klaida:', error);
        res.status(500).send('Įvyko klaida. Pabandykite vėliau.');
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`EuphoriaRP interneto dalis veikia per ${PORT} prievadą.`);
});

client.once(Events.ClientReady, async () => {
    console.log(`EuphoriaRP APP prisijungė kaip ${client.user.tag}!`);

    try {
        const channel = await client.channels.fetch(VERIFY_CHANNEL_ID);

        if (!channel || !channel.isTextBased()) {
            console.error('Patvirtinimo kanalas nerastas.');
            return;
        }

        // Patikriname, ar patvirtinimo žinutė jau paskelbta.
        const messages = await channel.messages.fetch({ limit: 50 });

        const existingMessage = messages.find(message =>
            message.author.id === client.user.id &&
            message.components.some(row =>
                row.components.some(component => component.url === verifyUrl)
            )
        );

        if (existingMessage) {
            console.log('Patvirtinimo žinutė jau yra paskelbta.');
            return;
        }

        const embed = new EmbedBuilder()
            .setColor('#B65CE2')
            .setTitle('💜 EuphoriaRP • Paskyros patvirtinimas')
            .setDescription(
                'Sveiki atvykę į **EuphoriaRP**!\n\n' +
                'Norėdami gauti prieigą prie serverio kanalų, patvirtinkite savo Discord paskyrą.\n\n' +
                'Paspauskite žemiau esantį mygtuką ir atlikite patvirtinimą.'
            )
            .setFooter({ text: 'EuphoriaRP • Tavo istorija prasideda čia.' });

        const button = new ButtonBuilder()
            .setLabel('Pasitvirtinti')
            .setStyle(ButtonStyle.Link)
            .setURL(verifyUrl);

        const row = new ActionRowBuilder().addComponents(button);

        await channel.send({
            embeds: [embed],
            components: [row]
        });

        console.log('Patvirtinimo žinutė sėkmingai paskelbta.');

    } catch (error) {
        console.error('Nepavyko paskelbti patvirtinimo žinutės:', error);
    }
});

// Patikriname, ar visi reikalingi nustatymai yra įrašyti.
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

client.login(DISCORD_TOKEN);
