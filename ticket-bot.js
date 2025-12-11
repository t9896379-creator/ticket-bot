// =========================
// BOT DE TICKETS - COMPLETO
// =========================

const {
    Client,
    GatewayIntentBits,
    Partials,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    PermissionsBitField,
    SlashCommandBuilder,
    Routes,
    AttachmentBuilder
} = require("discord.js");

const { REST } = require("@discordjs/rest");
require("dotenv").config();
const fs = require("fs");

// =========================
// VARIÁVEIS DO .env
// =========================

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const CATEGORY_ID = process.env.TICKET_CATEGORY_ID;
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID;
const LOGS_CHANNEL_ID = process.env.LOGS_CHANNEL_ID;

// =========================
// INICIAR CLIENTE
// =========================

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ],
    partials: [Partials.Channel]
});

// =========================
// REGISTRAR SLASH COMMANDS
// =========================

const commands = [
    new SlashCommandBuilder()
        .setName("painel")
        .setDescription("Cria o painel de tickets"),

    new SlashCommandBuilder()
        .setName("fecharticket")
        .setDescription("Fecha o ticket atual e envia o relatório para logs")
];

const rest = new REST({ version: "10" }).setToken(TOKEN);

(async () => {
    try {
        console.log("Registrando comandos...");
        await rest.put(
            Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
            { body: commands }
        );
        console.log("Comandos registrados!");
    } catch (err) {
        console.error(err);
    }
})();

// =========================
// ON READY
// =========================

client.once("ready", () => {
    console.log(`Bot iniciado como ${client.user.tag}`);
});

// =========================
// /PAINEL
// =========================

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "painel") {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("open_ticket")
                .setLabel("🎫 Criar Ticket")
                .setStyle(ButtonStyle.Primary),

            new ButtonBuilder()
                .setCustomId("open_pedido")
                .setLabel("🛒 Fazer Pedido")
                .setStyle(ButtonStyle.Success)
        );

        await interaction.reply({
            content: "**Selecione uma opção abaixo:**",
            components: [row]
        });
    }
});

// =========================
// BOTÕES
// =========================

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isButton()) return;

    if (interaction.customId === "open_ticket" || interaction.customId === "open_pedido") {

        const modal = new ModalBuilder()
            .setCustomId("ticket_modal")
            .setTitle(interaction.customId === "open_ticket" ? "Abrir Ticket" : "Novo Pedido");

        const assunto = new TextInputBuilder()
            .setCustomId("assunto")
            .setLabel("Assunto:")
            .setStyle(TextInputStyle.Short)
            .setRequired(true);

        const descricao = new TextInputBuilder()
            .setCustomId("descricao")
            .setLabel("Descrição:")
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true);

        modal.addComponents(
            new ActionRowBuilder().addComponents(assunto),
            new ActionRowBuilder().addComponents(descricao)
        );

        await interaction.showModal(modal);
    }
});

// =========================
// MODAL → CRIAR TICKET
// =========================

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isModalSubmit()) return;

    if (interaction.customId === "ticket_modal") {

        const assunto = interaction.fields.getTextInputValue("assunto");
        const descricao = interaction.fields.getTextInputValue("descricao");

        const channel = await interaction.guild.channels.create({
            name: `ticket-${interaction.user.username}`,
            type: ChannelType.GuildText,
            parent: CATEGORY_ID,
            permissionOverwrites: [
                {
                    id: interaction.guild.id,
                    deny: [PermissionsBitField.Flags.ViewChannel]
                },
                {
                    id: interaction.user.id,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory
                    ]
                },
                {
                    id: STAFF_ROLE_ID,
                    allow: [
                        PermissionsBitField.Flags.ViewChannel,
                        PermissionsBitField.Flags.SendMessages,
                        PermissionsBitField.Flags.ReadMessageHistory
                    ]
                }
            ]
        });

        channel.send(
            `🎟 **Novo ticket aberto!**\n👤 **Usuário:** ${interaction.user}\n📌 **Assunto:** ${assunto}\n📝 **Descrição:**\n${descricao}`
        );

        interaction.reply({
            content: `Seu ticket foi criado: ${channel}`,
            ephemeral: true
        });

        const logs = interaction.guild.channels.cache.get(LOGS_CHANNEL_ID);
        logs?.send(`📄 Ticket criado por ${interaction.user}\n➡️ Canal: ${channel}`);
    }
});

// =========================
// /FECHARTICKET
// =========================

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    if (interaction.commandName !== "fecharticket") return;

    const canal = interaction.channel;

    if (!canal.name.includes("ticket-")) {
        return interaction.reply({
            content: "❌ Este comando só pode ser usado **dentro de um ticket**.",
            ephemeral: true
        });
    }

    // Coletar mensagens
    const mensagens = await canal.messages.fetch({ limit: 100 });

    let texto = `📁 LOG DO TICKET: ${canal.name}\n`;
    texto += `Fechado por: ${interaction.user.tag}\n\n`;

    mensagens.reverse().forEach(msg => {
        texto += `[${msg.createdAt.toLocaleString()}] ${msg.author.tag}: ${msg.content}\n`;
    });

    // Criar arquivo
    const arquivoNome = `ticket-${canal.id}.txt`;
    fs.writeFileSync(arquivoNome, texto);

    const arquivo = new AttachmentBuilder(arquivoNome);

    const logs = interaction.guild.channels.cache.get(LOGS_CHANNEL_ID);

    await logs.send({
        content: `🔒 Ticket **${canal.name}** foi fechado por **${interaction.user.tag}**.`,
        files: [arquivo]
    });

    fs.unlinkSync(arquivoNome);

    await interaction.reply("✔ Ticket será fechado em 3 segundos...");

    setTimeout(() => canal.delete().catch(() => {}), 3000);
});

// =========================
// LOGIN
// =========================

client.login(TOKEN);
