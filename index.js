require('dotenv').config();

const { Client, GatewayIntentBits, EmbedBuilder } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers
    ]
});

client.once('ready', () => {
    console.log(`EuphoriaRP APP prisijungė kaip ${client.user.tag}!`);
});

client.on('guildMemberAdd', async (member) => {
    const channelId = '1583101422533218355';

    const channel = await member.guild.channels.fetch(channelId).catch(() => null);
    if (!channel) return;

    const accountCreated = Math.floor(member.user.createdTimestamp / 1000);
    const joinedAt = Math.floor(Date.now() / 1000);

    const embed = new EmbedBuilder()
        .setColor('#B65CE2')
        .setTitle('💜 Naujas narys prisijungė!')
        .setThumbnail(member.user.displayAvatarURL())
        .setDescription(`Sveiki atvykę į EuphoriaRP, ${member}!`)
        .addFields(
            { name: 'Discord paskyra sukurta', value: `<t:${accountCreated}:D>`, inline: true },
            { name: 'Prisijungė prie serverio', value: `<t:${joinedAt}:F>`, inline: true },
            { name: 'Nario ID', value: member.id }
        )
        .setFooter({ text: 'EuphoriaRP • Narių registracija' })
        .setTimestamp();

    await channel.send({ embeds: [embed] });
});

client.login(process.env.DISCORD_TOKEN);