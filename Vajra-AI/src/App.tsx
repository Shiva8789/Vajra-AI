
import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import AuthScreen from "./components/AuthScreen";
import { auth } from "./lib/firebase";
import { generateImage } from "./lib/gemini";
import { getAIResponse } from "./lib/chat";
import { createStructuredImagePrompt } from "./lib/promptUnderstanding";
import VoiceChat from "./components/voice-chat";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import MaskEditor from "./components/MaskEditor";

type Message = {
  role: "user" | "assistant";
  text: string;
};

type Chat = {
  id: string;
  title: string;
  messages: Message[];
};
const MAX_MESSAGES_PER_CHAT = 40;

function ChatApp({ user }: { user: User }) {

  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isVoiceMode, setIsVoiceMode] = useState(false);
  const [showImageGenerator, setShowImageGenerator] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePrompt, setImagePrompt] = useState("");
const [generatedImage, setGeneratedImage] = useState<string | null>(null);
const [imageLoading, setImageLoading] = useState(false);
const [uploadedImage, setUploadedImage] = useState<string | null>(null);
const [uploadedImageType, setUploadedImageType] = useState<string>("");
const [maskMode, setMaskMode] = useState(false);
const [maskImage, setMaskImage] = useState<string | null>(null);
const maskCanvasRef = useRef<HTMLCanvasElement>(null);
const imageUploadRef = useRef<HTMLInputElement>(null);
const isRestrictedImagePrompt = (prompt: string) => {
  const text = prompt.toLowerCase();

  const restrictedTerms = [
    "porn",
    "pornography",
    "explicit sexual",
    "sexual content",
    "sexual act",
    "nude",
    "vagina",
    "pussy",
    "dick",
    "nudity",
    "naked",
    "genitals",
    "erotic",
    "terrorist",
    "terrorism",
    "terror attack",
    "extremist propaganda",
  ];

  return restrictedTerms.some((term) => text.includes(term));
};
const handleImageUpload = (
  event: React.ChangeEvent<HTMLInputElement>
) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {
    alert("Please select a valid image.");
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    const result = reader.result as string;

    setUploadedImage(result);
    setUploadedImageType(file.type);
  };

  reader.readAsDataURL(file);
};

const removeUploadedImage = () => {
  setUploadedImage(null);
  setUploadedImageType("");

  if (imageUploadRef.current) {
    imageUploadRef.current.value = "";
  }
};

  const [chats, setChats] = useState<Chat[]>(() => {
    const saved = localStorage.getItem(`vajra_chats_${user.uid}`);

    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return [];
      }
    }

    return [];
  });

  const [activeChatId, setActiveChatId] = useState<string | null>(() => {
    return localStorage.getItem(`vajra_active_chat_${user.uid}`);
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    localStorage.setItem(`vajra_chats_${user.uid}`, JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    if (activeChatId) {
      localStorage.setItem(`vajra_active_chat_${user.uid}`, activeChatId);
    }
  }, [activeChatId]);
  const activeChat = chats.find(
  (chat) => chat.id === activeChatId
  );
  useEffect(() => {
  messagesEndRef.current?.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });
}, [activeChat?.messages, loading]);


  const createNewChat = () => {
    const newChat: Chat = {
      id: Date.now().toString(),
      title: "New Chat",
      messages: [
        {
          role: "assistant",
          text: "Namaste! I am Vajra AI. How can I help you today?",
        },
      ],
    };

    setChats((prev) => [newChat, ...prev]);
    setActiveChatId(newChat.id);
    setShowImageGenerator(false);
    setSidebarOpen(false);
  };

 const sendMessage = async () => {
  // A file-only message is valid: users can ask Vajra AI to inspect an image/file
  // even when the text field is empty.
  const promptText = message.trim();
  const attachment = selectedFile;
  if ((!promptText && !attachment) || loading) return;
  // MAX 40 messages reached → automatically create a new chat and keep sending.
  let targetChatId = activeChatId;
  if (targetChatId) {
    const currentChat = chats.find(
      (chat) => chat.id === targetChatId
    );

    if (
      currentChat &&
      currentChat.messages.length >= MAX_MESSAGES_PER_CHAT
    ) {
      const newChat: Chat = {
        id: Date.now().toString(),
        title: "New Chat",
        messages: [],
      };

      setChats((prev) => [newChat, ...prev]);
      setActiveChatId(newChat.id);
      // Continue sending this message (including its attachment) in the new chat.
      targetChatId = newChat.id;
    }
  }

  let chatId = targetChatId;

  if (!chatId) {
    const newChat: Chat = {
      id: Date.now().toString(),
      title: (promptText || attachment?.name || "Attached file").slice(0, 30),
      messages: [],
    };

    setChats((prev) => [newChat, ...prev]);

    chatId = newChat.id;
    setActiveChatId(chatId);
  }

  const displayText = promptText || (attachment ? `Please analyze this attachment: ${attachment.name}` : "");
  const userMessage: Message = {
    role: "user",
    text: attachment ? `${displayText}\n\n📎 ${attachment.name}` : displayText,
  };

  setChats((prev) =>
    prev.map((chat) =>
      chat.id === chatId
        ? {
            ...chat,
            title:
              chat.messages.length === 0
                ? (promptText || attachment?.name || "Attached file").slice(0, 30)
                : chat.title,
            messages: [...chat.messages, userMessage],
          }
        : chat
    )
  );

  setMessage("");
  setSelectedFile(null);
  if (fileInputRef.current) fileInputRef.current.value = "";
  setLoading(true);

  try {
  const currentChat = chats.find(
    (chat) => chat.id === chatId
  );

  const conversationHistory =
    currentChat?.messages || [];

  const identityQuestion =
    /who (made|created|developed) you|who is your developer|who built you|tumhe kisne banaya|tumhe kisne banaya hai|kisne banaya/i.test(
      promptText
    ) && !attachment;

  let aiReply: string;

  if (identityQuestion) {
    aiReply =
      "Vajra AI application को Shiva Chauhan ने develop किया है। इसमें Chat के लिए Groq और Live Voice के लिए Google Gemini integrate किए गए हैं। Groq और Google अपनी-अपनी AI services प्रदान करते हैं, लेकिन Vajra AI application Shiva Chauhan का project है।";
  } else {
    aiReply = await getAIResponse(
      promptText || (attachment ? "Please analyze the attached image or file and explain its contents." : "Please help me."),
      conversationHistory,
      attachment || undefined
    );
  }

  // इसके नीचे तुम्हारा existing code जैसा है वैसा ही रहने दो

    setChats((prev) =>
      prev.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              messages: [
                ...chat.messages,
                {
                  role: "assistant",
                  text: aiReply,
                },
              ],
            }
          : chat
      )
    );
  } catch (error) {
    console.error("Send message error:", error);
    const errorText = error instanceof Error ? error.message : "Chat request failed. Please try again.";
    setChats((prev) => prev.map((chat) => chat.id === chatId
      ? { ...chat, messages: [...chat.messages, { role: "assistant", text: `Sorry, I couldn't complete that request. ${errorText}` }] }
      : chat));
  } finally {
    setLoading(false);
  }
};
const regenerateResponse = async () => {
  if (!activeChatId || loading) return;

  const currentChat = chats.find(
    (chat) => chat.id === activeChatId
  );

  if (!currentChat) return;

  const lastUserMessage = [...currentChat.messages]
    .reverse()
    .find((msg) => msg.role === "user");

  if (!lastUserMessage) return;

  setLoading(true);

  try {
    const aiReply = await getAIResponse(
      lastUserMessage.text
    );

    setChats((prev) =>
      prev.map((chat) => {
        if (chat.id !== activeChatId) {
          return chat;
        }

        const lastMessage =
          chat.messages[chat.messages.length - 1];

        const messagesWithoutLastAI =
          lastMessage?.role === "assistant"
            ? chat.messages.slice(0, -1)
            : chat.messages;

        return {
          ...chat,
          messages: [
            ...messagesWithoutLastAI,
            {
              role: "assistant",
              text: aiReply,
            },
          ],
        };
      })
    );
  } catch (error) {
    console.error("Regenerate error:", error);
    const errorText = error instanceof Error ? error.message : "Chat request failed. Please try again.";
    setChats((prev) => prev.map((chat) => chat.id === activeChatId
      ? { ...chat, messages: [...chat.messages, { role: "assistant", text: `Sorry, I couldn't regenerate that response. ${errorText}` }] }
      : chat));
  } finally {
    setLoading(false);
  }
};

 const startVoiceInput = () => {
  const SpeechRecognition =
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Voice input is not supported on this device.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-US";
  recognition.interimResults = false;

  recognition.onstart = () => {
    setIsListening(true);
  };

  recognition.onend = () => {
    setIsListening(false);
  };

  recognition.onresult = (event: any) => {
    const text = event.results[0][0].transcript;
    setMessage(text);
  };

  recognition.start();
};

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    const supportedImage = file.type.startsWith("image/");
    const supportedText = file.type.startsWith("text/") ||
      /json|javascript|xml|csv/.test(file.type) ||
      /\.(txt|md|csv|json|xml|js|ts|tsx|jsx|html|css)$/i.test(file.name);
    if (!supportedImage && !supportedText) {
      alert("Supported attachments: images, TXT, MD, CSV, JSON, XML, JS, TS, HTML and CSS files.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      alert("Please attach a file smaller than 3 MB.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setSelectedFile(file);
  };

  const deleteAllChats = () => {
  localStorage.removeItem(`vajra_chats_${user.uid}`);
  localStorage.removeItem(`vajra_active_chat_${user.uid}`);

  setChats([]);
  setActiveChatId(null);
};
const deleteSingleChat = (chatId: string) => {
  setChats((prev) =>
    prev.filter((chat) => chat.id !== chatId)
  );

  if (activeChatId === chatId) {
    setActiveChatId(null);
    localStorage.removeItem(`vajra_active_chat_${user.uid}`);
  }
};

  return (
    <div className="vedant-app">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <button
  className="mobile-sidebar-close"
  onClick={() => setSidebarOpen(false)}
  aria-label="Close chat history"
>
  ×
</button>
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-icon">V</div>
            <span>Vajra AI</span>
          </div>
        </div>

        <button
          className="new-chat-button"
          onClick={createNewChat}
        >
          + New Chat
        </button>

        <div className="sidebar-section-title">
          Chat History
        </div>

        <div className="chat-history">
          {chats.length === 0 && (
            <div className="empty-history">
              No previous chats
            </div>
          )}

          {chats.map((chat) => (
  <div
    key={chat.id}
    className="history-item-wrapper"
  >
    <button
      className={`history-item ${
        chat.id === activeChatId ? "active" : ""
      }`}
      onClick={() => {
  setActiveChatId(chat.id);
  setShowImageGenerator(false);
  setSidebarOpen(false);
}}
    >
      <span>💬</span>
      <span>{chat.title}</span>
    </button>

    <button
      className="delete-single-chat"
      onClick={(e) => {
        e.stopPropagation();
        deleteSingleChat(chat.id);
      }}
      title="Delete this chat"
    >
      🗑
    </button>
  </div>
))}
        </div>
        
        <button
  className="sidebar-option"
  onClick={deleteAllChats}
>
  🗑 Delete History
</button>

        <div className="sidebar-bottom">
          <button className="sidebar-option">
            ⚙ Settings
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="topbar-left">
  <button
  className="menu-button"
  onClick={() => setSidebarOpen(true)}
  aria-label="Open chat history"
>
  ⋮
</button>

  <div>
    <strong>Vajra AI</strong>
    <span className="online-status">
      ● Online
    </span>
  </div>
</div>

          <div className="topbar-actions">
            <button
              className="image-button"
              onClick={() => setShowImageGenerator(true)}
            >
              🎨 Image Studio
            </button>

            <div className="account-actions">
              <div className="account-identity">
                <span className="user-avatar" aria-label="Account">{(user.displayName || user.email || "V").charAt(0).toUpperCase()}</span>
                <span className="account-email">{user.email}</span>
                {user.email?.toLowerCase() === "shivac917067@gmail.com" && <span className="admin-badge">ADMIN</span>}
              </div>
              <button className="signout-button" onClick={() => signOut(auth)} title="Sign out">Sign out</button>
            </div>
          </div>
        </header>

        {showImageGenerator ? (
          <section className="workspace image-workspace">
            <div className="image-studio-card">
              <div className="image-studio-icon">
                🎨
              </div>

              <h2>Image Studio</h2>

              <p>
                Create images from your ideas with Vajra AI.
              </p>
              <div className="image-prompt-wrapper">

  {/* Upload button */}
  <button
    type="button"
    className="image-upload-button"
    onClick={() => imageUploadRef.current?.click()}
    title="Upload reference image"
    aria-label="Upload reference image"
  >
    +
  </button>

  {/* Hidden image input */}
  <input
    ref={imageUploadRef}
    type="file"
    accept="image/*"
    hidden
    onChange={handleImageUpload}
  />

  {/* Image prompt */}
  <input
    type="text"
    placeholder={
      uploadedImage
        ? "Tell Vajra AI what to create from this image..."
        : "Describe the image you want..."
    }
    className="image-prompt"
    value={imagePrompt}
    onChange={(e) => setImagePrompt(e.target.value)}
  />

</div>

{/* Uploaded image preview */}
{uploadedImage && (
  <div className="uploaded-image-preview">

    <img
      src={uploadedImage}
      alt="Uploaded reference"
    />

    <button
      type="button"
      className="remove-uploaded-image"
      onClick={removeUploadedImage}
      title="Remove image"
      aria-label="Remove uploaded image"
    >
      ×
    </button>

  </div>
)}
{uploadedImage && (
  <div className="image-to-image-hint">
    <span>🖼️</span>
    <span>
      Reference image selected — your prompt will be used
      to transform this image.
    </span>
  </div>
)}
{uploadedImage && (
  <button
    type="button"
    className="mask-edit-button"
    onClick={() => setMaskMode((prev) => !prev)}
  >
    {maskMode ? "✓ Mask Editing On" : "✏️ Edit Selected Area"}
  </button>
)}
{uploadedImage && maskMode && (
  <MaskEditor
    image={uploadedImage}
    onSave={(mask) => {
      setMaskImage(mask);
      setMaskMode(false);
    }}
    onCancel={() => {
      setMaskMode(false);
    }}
  />
)}
{uploadedImage && maskMode && (
  <div className="mask-editor">

    <p className="mask-editor-title">
      Paint over the area you want Vajra AI to change.
    </p>

    <canvas
      ref={maskCanvasRef}
      className="mask-canvas"
    />

    <button
      type="button"
      className="clear-mask-button"
      onClick={() => {
        const canvas = maskCanvasRef.current;

        if (!canvas) return;

        const context = canvas.getContext("2d");

        if (!context) return;

        context.clearRect(
          0,
          0,
          canvas.width,
          canvas.height
        );

        setMaskImage(null);
      }}
    >
      Clear Selection
    </button>

  </div>
)}
{uploadedImage && maskMode && (
  <button
    type="button"
    className="save-mask-button"
    onClick={() => {
      const canvas = maskCanvasRef.current;

      if (!canvas) return;

      const maskData = canvas.toDataURL("image/png");

      setMaskImage(maskData);
    }}
  >
    ✓ Save Mask
  </button>
)}

<button
  className="generate-image-button"
  onClick={async () => {
    if (!imagePrompt.trim()) {
      alert("Please describe the image first.");
      return;
    }

    try {
      setImageLoading(true);

      const structuredPrompt =
  createStructuredImagePrompt(imagePrompt);

const image = await generateImage(
  structuredPrompt.finalPrompt,
  uploadedImage || undefined,
  uploadedImageType || undefined
   
);

      setGeneratedImage(image);
    } catch (error) {
      console.error("IMAGE GENERATION ERROR:", error);

      alert(
        error instanceof Error
          ? error.message
          : "Image generation failed."
      );
    } finally {
      setImageLoading(false);
    }
  }}
  disabled={imageLoading}
>
  {imageLoading ? "Generating..." : "Generate Image"}
</button>

{generatedImage && (
  <img
    src={generatedImage}
    alt="Generated"
    style={{
      width: "100%",
  maxWidth: "850px",
  height: "auto",
  objectFit: "contain",
  borderRadius: "12px",
    }}
  />
)}
{generatedImage && (
  <button
    className="download-image-button"
    onClick={() => {
      const a = document.createElement("a");
      a.href = generatedImage;
      a.download = "vedant-ai-image.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }}
  >
    ⬇ Download Image
  </button>
)}

              <button
                className="back-chat-button"
                onClick={() =>
                  setShowImageGenerator(false)
                }
              >
                ← Back to Chat
              </button>
            </div>
          </section>
        ) : (
          <section className="workspace">
            <div className="messages-container">
              {!activeChat && (
                <div className="welcome-screen">
                  <div className="welcome-icon">
                    V
                  </div>

                  <h1>
                    How can I help you today?
                  </h1>

                  <p>
                    Ask anything, upload a file, or create
                    an image.
                  </p>
                </div>
              )}

              {activeChat?.messages.map(
                (msg, index) => (
                  <div
                    key={index}
                     ref={
        index === activeChat.messages.length - 1
          ? messagesEndRef
          : undefined
      }
                    className={`message-row ${msg.role}`}
                  >
                    <div className="message-avatar">
                      {msg.role === "user"
                        ? "U"
                        : "V"}
                    </div>

                    <div className="message-content">
                      <div className="message-name">
                        {msg.role === "user"
                          ? "You"
                          : "Vajra AI"}
                      </div>

                      <div className="message-text">
  <ReactMarkdown remarkPlugins={[remarkGfm]}>
    {msg.text}
  </ReactMarkdown>
</div>
                      <button
  className="copy-message-button"
  onClick={() =>
    navigator.clipboard.writeText(msg.text)
  }
  title="Copy"
  aria-label="Copy message"
>
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
</button>
                    </div>
                  </div>
                )
              )}

              {loading && (
                <div className="message-row assistant">
                  <div className="message-avatar">
                    V
                  </div>

                  <div className="message-content">
                    <div className="message-name">
                      Vajra AI
                    </div>

                    <div className="message-text">
                      Thinking...
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="composer-wrapper">

  <div className="composer">

    {selectedFile && (
      <div className="selected-file">
        <span className="selected-file-name">
          📎 {selectedFile.name}
        </span>

        <button
          type="button"
          className="remove-selected-file"
          onClick={() => setSelectedFile(null)}
          title="Remove file"
          aria-label="Remove file"
        >
          ×
        </button>
      </div>
    )}

                <button
                  className="attach-button"
                  onClick={() =>
                    fileInputRef.current?.click()
                  }
                  title="Attach file"
                >
                  +
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,text/*,.txt,.md,.csv,.json,.xml,.js,.ts,.tsx,.jsx,.html,.css"
                  hidden
                  onChange={(e) =>
                    handleFileSelect(
                      e.target.files?.[0]
                    )
                  }
                />

                <input
                  className="message-input"
                  type="text"
                  value={message}
                  placeholder="Message Vajra AI..."
                  onChange={(e) =>
                    setMessage(e.target.value)
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      sendMessage();
                    }
                  }}
                />
                <button
  className="voice-button"
  onClick={startVoiceInput}
  title="Voice Input"
>
  {isListening ? "🎙️" : "🎙️"}
</button>
<button
  className="voice-chat-button"
  onClick={() => setIsVoiceMode(true)}
  title="Voice Chat"
>
  🎧
</button>

                <button
                  className={`send-button ${(message.trim() || selectedFile) ? "send-button-ready" : ""}`}
                  onClick={sendMessage}
                  type="button"
                  aria-label="Send message"
                  title={selectedFile || message.trim() ? "Send message" : "Write a message or attach a file"}
                  disabled={
                    loading || (!message.trim() && !selectedFile)
                  }
                >
                  ↑
                </button>
              </div>


              <div className="composer-hint">
                Vajra AI can make mistakes. Check
                important information.
              </div>
            </div>
          </section>
        )}
              </main>

      {isVoiceMode && (
        <VoiceChat
          onClose={() => setIsVoiceMode(false)}
        />
      )}

    </div>
  );
}
      



export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  if (!authReady) {
    return <main className="login-page"><div className="auth-loading">Loading Vajra AI…</div></main>;
  }

  if (!user) return <AuthScreen />;
  return <ChatApp key={user.uid} user={user} />;
}
