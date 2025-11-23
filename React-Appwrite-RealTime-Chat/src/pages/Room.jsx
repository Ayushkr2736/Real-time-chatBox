// src/pages/Room.jsx
import React, { useState, useEffect, useCallback, useRef } from "react";
import client, {
  databases,
  DATABASE_ID,
  COLLECTION_ID_MESSAGES,
} from "../appwriteConfig";
import { ID, Query } from "appwrite";
import Header from "../components/Header";
import { useAuth } from "../utils/AuthContext";
import { Trash2 } from "react-feather";

const SEND_COOLDOWN_MS = 1000;
const RETRY_BASE_MS = 500;

const Room = () => {
  const { user } = useAuth();
  const [messageBody, setMessageBody] = useState("");
  const [messages, setMessages] = useState([]);

  const lastSentRef = useRef(0);
  const isSendingRef = useRef(false);

  // Fetch messages once
  useEffect(() => {
    let mounted = true;

    const loadMessages = async () => {
      try {
        const res = await databases.listDocuments(
          DATABASE_ID,
          COLLECTION_ID_MESSAGES,
          [Query.orderAsc("$createdAt"), Query.limit(200)]
        );
        if (mounted) setMessages(res.documents);
      } catch (err) {
        console.error("Error loading messages:", err);
      }
    };

    loadMessages();

    // Real-time subscription
    const unsub = client.subscribe(
      [`databases.${DATABASE_ID}.collections.${COLLECTION_ID_MESSAGES}.documents`],
      (res) => {
        const event = res.events[0];
        const payload = res.payload;

        setMessages((prev) => {
          if (event.includes("create")) {
            if (prev.some((m) => m.$id === payload.$id)) return prev;
            return [...prev, payload];
          }
          if (event.includes("delete")) {
            return prev.filter((m) => m.$id !== payload.$id);
          }
          if (event.includes("update")) {
            return prev.map((m) => (m.$id === payload.$id ? payload : m));
          }
          return prev;
        });
      }
    );

    return () => {
      mounted = false;
      try {
        unsub();
      } catch {}
    };
  }, []);

  // Send message with cooldown + retry on 429
  const sendMessage = useCallback(
    async (text) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const now = Date.now();
      if (now - lastSentRef.current < SEND_COOLDOWN_MS) {
        alert("Slow down — you're sending messages too fast.");
        return;
      }

      if (isSendingRef.current) return;
      isSendingRef.current = true;

      let attempt = 0;
      while (attempt < 5) {
        try {
          await databases.createDocument(
            DATABASE_ID,
            COLLECTION_ID_MESSAGES,
            ID.unique(),
            {
              body: trimmed,
              user_id: user.$id,
              username: user.name || "Anonymous",
            }
          );

          lastSentRef.current = Date.now();
          isSendingRef.current = false;
          return;
        } catch (err) {
          if (err?.code === 429) {
            const delay = RETRY_BASE_MS * Math.pow(2, attempt);
            await new Promise((r) => setTimeout(r, delay));
            attempt++;
            continue;
          }
          console.error("Message send error:", err);
          isSendingRef.current = false;
          return;
        }
      }

      isSendingRef.current = false;
    },
    [user]
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const text = messageBody;
    setMessageBody("");
    await sendMessage(text);
  };

  const deleteMessage = async (id) => {
    try {
      await databases.deleteDocument(
        DATABASE_ID,
        COLLECTION_ID_MESSAGES,
        id
      );
    } catch (err) {
      console.error("Delete message error:", err);
    }
  };

  return (
    <main className="room--container">
      <Header />

      <div className="message--container">
        {messages.map((msg) => (
          <div key={msg.$id} className="message--wrapper">
            <p className="message--username">{msg.username}</p>
            <div className="message--body">
              <span>{msg.body}</span>

              {msg.user_id === user.$id && (
                <Trash2
                  className="delete--btn"
                  onClick={() => deleteMessage(msg.$id)}
                />
              )}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="message--form">
        <textarea
          required
          maxLength="200"
          placeholder="Type your message..."
          onChange={(e) => setMessageBody(e.target.value)}
          value={messageBody}
        />

        <button type="submit" className="btn btn--secondary">
          Send
        </button>
      </form>
    </main>
  );
};

export default Room;
