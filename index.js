import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState
} from '@whiskeysockets/baileys';

import { Boom } from '@hapi/boom';
import qrcode from 'qrcode-terminal';

async function startBot() {
  const { state, saveCreds } =
    await useMultiFileAuthState('./auth');

  const sock = makeWASocket({
    auth: state
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('BOT CONNECTED SUCCESSFULLY');
    }

    if (connection === 'close') {
      const status = new Boom(lastDisconnect?.error)
        .output.statusCode;

      if (status !== DisconnectReason.loggedOut) {
        startBot();
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const jid = msg.key.remoteJid;

      if (!jid?.endsWith('@g.us')) continue;

      const text =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        '';

      const isAdmin = async () => {
        const group = await sock.groupMetadata(jid);
        const sender = msg.key.participant;

        const member = group.participants.find(
          p => p.id === sender
        );

        return member?.admin != null;
      };

      // قائمة الأوامر
      if (text === '.مساعدة') {
        await sock.sendMessage(jid, {
          text: '🤖 بوت علي\n\n.مساعدة\n🛡️ حماية الروابط قيد التفعيل'
        });
        continue;
      }

      // منع الروابط
      const linkPattern =
        /(https?:\/\/|www\.|chat\.whatsapp\.com\/|wa\.me\/)/i;

      if (linkPattern.test(text)) {
        try {
          if (await isAdmin()) continue;

          await sock.sendMessage(jid, {
            delete: msg.key
          });

          await sock.sendMessage(jid, {
            text: '🚫 يمنع إرسال الروابط في المجموعة!'
          });

        } catch (error) {
          console.log('Delete error:', error);
        }
      }
    }
  });
}

startBot();
