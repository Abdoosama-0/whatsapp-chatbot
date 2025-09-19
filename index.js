const P = require('pino')                     // Logger library
const NodeCache = require('node-cache')       // Simple in-memory caching
const QRCode = require('qrcode')              // Library for generating QR codes
const { useMultiFileAuthState, Browsers, makeWASocket, DisconnectReason } = require('baileys') 
// Importing Baileys functions for WhatsApp connection

const groupCache = new NodeCache()            // Cache to store group metadata


async function connect() {
  // Load or create authentication state (session data)
  const { state, saveCreds } = await useMultiFileAuthState("auth_info_baileys")

  // Create WhatsApp socket connection
  const sock = makeWASocket({
    auth: state,                              // Authentication state
    logger: P(),                              // Enable logging
    browser: Browsers.macOS("Google Chrome"), // Fake browser info (user agent)
    markOnlineOnConnect: false,               // Prevent showing online status immediately
    cachedGroupMetadata: async (jid) => groupCache.get(jid) // Use cache for group info
  })

  // Save updated authentication credentials automatically 
  sock.ev.on("creds.update", saveCreds)


  // Handle connection updates (QR, reconnect, disconnect, etc.)
  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update

    // If QR code is received, display it in terminal
    if (qr) {
      console.log(await QRCode.toString(qr, { type: 'terminal', small: true }))
    }

    // If connection is closed due to restart requirement → reconnect
    if (connection === 'close' &&
        (lastDisconnect?.error)?.output?.statusCode === DisconnectReason.restartRequired) {
      connect() // Recreate socket
    }
  })


  // Handle incoming messages
  sock.ev.on("messages.upsert", async (m) => {
    const msg = m.messages[0]  // Get the first new message

    // If the message is not from me and has content
    if (!msg.key.fromMe && msg.message) {
      const from = msg.key.remoteJid                       // Sender ID
      const text = msg.message.conversation || msg.message.extendedTextMessage?.text // Extract text

      // Check user input and respond accordingly
      if (text?.toLowerCase() === "1") {
        // Price list
        await sock.sendMessage(from, { text: "💰 Price List:\n- Coffee: 30 EGP\n- Tea: 15 EGP\n- Latte: 40 EGP" })
      } else if (text?.toLowerCase() === "2") {
        // Address list
        await sock.sendMessage(from, { text: "📍 Addresses:\n- Cairo: Tahrir Street\n- Giza: University Street" })
      } else {
        // Main menu (default response)
        await sock.sendMessage(from, { 
          text: "👋 Welcome! Choose from the menu:\n\n1️⃣ Prices\n2️⃣ Addresses\n\nType the number" 
        })
      }
    }
  })
}

// Start the connection
connect()
