"use strict";

(() => {
  const accessScreen = document.getElementById("accessScreen");
  const assistantScreen = document.getElementById("assistantScreen");
  const accessForm = document.getElementById("accessForm");
  const accessCodeInput = document.getElementById("accessCode");
  const accessStatus = document.getElementById("accessStatus");
  const lockBtn = document.getElementById("lockBtn");
  const welcomeScreen = document.getElementById("welcomeScreen");
  const messagesEl = document.getElementById("messages");
  const messageInput = document.getElementById("messageInput");
  const sendBtn = document.getElementById("sendBtn");
  const promptButtons = document.querySelectorAll(".prompt");

  let accessCode = "";
  let history = [];
  let busy = false;

  accessForm.addEventListener("submit", (event) => {
    event.preventDefault();
    accessCode = accessCodeInput.value.trim();
    if (!accessCode) return;
    accessStatus.textContent = "";
    accessScreen.classList.add("hidden");
    assistantScreen.classList.remove("hidden");
    lockBtn.classList.remove("hidden");
    messageInput.focus();
  });

  lockBtn.addEventListener("click", lockSession);
  sendBtn.addEventListener("click", sendMessage);

  messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  });

  messageInput.addEventListener("input", () => {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 150) + "px";
  });

  promptButtons.forEach((button) => {
    button.addEventListener("click", () => {
      messageInput.value = button.textContent.trim();
      sendMessage();
    });
  });

  function lockSession() {
    accessCode = "";
    history = [];
    messagesEl.replaceChildren();
    messagesEl.classList.add("hidden");
    welcomeScreen.classList.remove("hidden");
    assistantScreen.classList.add("hidden");
    lockBtn.classList.add("hidden");
    accessScreen.classList.remove("hidden");
    accessForm.reset();
    accessStatus.textContent = "Session locked. Your chat history was cleared from this page.";
  }

  function addMessage(text, role) {
    const row = document.createElement("div");
    row.className = "message " + (role === "user" ? "user" : "ai");
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  async function sendMessage() {
    const text = messageInput.value.trim();
    if (!text || busy || !accessCode) return;

    busy = true;
    sendBtn.disabled = true;
    messageInput.value = "";
    messageInput.style.height = "auto";
    welcomeScreen.classList.add("hidden");
    messagesEl.classList.remove("hidden");
    addMessage(text, "user");
    history.push({ role: "user", content: text });

    const typing = document.createElement("div");
    typing.className = "typing";
    typing.textContent = "Saeed AI is thinking…";
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-saeed-ai-code": accessCode
        },
        body: JSON.stringify({ messages: history.slice(-12) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401) {
          accessCode = "";
          assistantScreen.classList.add("hidden");
          accessScreen.classList.remove("hidden");
          lockBtn.classList.add("hidden");
          accessForm.reset();
          accessStatus.textContent = "That beta access code is not valid. Please try again.";
          return;
        }
        throw new Error(data.error || "The assistant could not complete that request.");
      }
      if (!data.reply || typeof data.reply !== "string") {
        throw new Error("The assistant returned an empty response. Please try again.");
      }
      history.push({ role: "assistant", content: data.reply });
      addMessage(data.reply, "assistant");
    } catch (error) {
      addMessage(error.message || "Connection failed. Please try again.", "assistant");
    } finally {
      typing.remove();
      busy = false;
      sendBtn.disabled = false;
      messageInput.focus();
    }
  }
})();