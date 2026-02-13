// ================================================================
// UNITY WEBGL ↔ SOCKET.IO BRIDGE (TIMING-PROOF VERSION)
// Guarantees delivery even if Unity loads late
// ================================================================

window.UnitySocketBridge = (function () {

    let socket = null;
    let isConnected = false;
    const pendingMessages = [];

    function log(msg) {
        console.log("[UnitySocketBridge] " + msg);
    }

    function isUnityReady() {
        return !!(window.unityInstance &&
                  window.unityInstance.SendMessage &&
                  typeof window.unityInstance.SendMessage === "function");
    }

    // 🔥 NEW: actively wait for Unity instead of trusting one signal
    function waitForUnityThenFlush() {
        const check = setInterval(() => {
            if (isUnityReady()) {
                clearInterval(check);
                log("✅ CONFIRMED: Unity is truly ready — flushing queue");

                while (pendingMessages.length > 0) {
                    const item = pendingMessages.shift();
                    window.unityInstance.SendMessage(
                        "GameSocketManager",
                        item.method,
                        item.payload
                    );
                }
            }
        }, 300);
    }

    function connect(serverUrl, path) {

        if (socket) {
            log("Socket already created.");
            return;
        }

        log("Connecting to: " + serverUrl + " | Path: " + path);

        socket = io(serverUrl, {
            path: path,
            transports: ["polling", "websocket"],
            upgrade: true
        });

        socket.on("connect", () => {
            isConnected = true;
            log("CONNECTED: " + socket.id);
            // sendToUnity("OnBrowserConnected", socket.id);
            socket.emit("registerUnity", { unityId: socket.id });
        });

        socket.on("disconnect", (reason) => {
            isConnected = false;
            log("DISCONNECTED: " + reason);
            sendToUnity("OnBrowserDisconnected", reason);
        });

        socket.on("registered", (data) => {
            log("SERVER REGISTERED UNITY");
            // sendToUnity("OnBrowserSocketEvent", JSON.stringify({
            //     event: "registered",
            //     data: data
            // }));
        });

        socket.on("startSession", (payload) => {
            log("RECEIVED startSession FROM SERVER");

            const envelope = JSON.stringify({
                event: "startSession",
                data: payload
            });

            sendToUnity("OnBrowserSocketEvent", envelope);
        });

        socket.on("connect_error", (err) => {
            log("CONNECT ERROR: " + err.message);
            sendToUnity("OnBrowserError", err.message);
        });

        // Start waiting loop immediately
        waitForUnityThenFlush();
    }

    function sendToUnity(method, payload) {

        if (!isUnityReady()) {
            log("⚠️ Unity not ready — QUEUING → " + method);
            pendingMessages.push({ method, payload });
            return;
        }

        window.unityInstance.SendMessage(
            "GameSocketManager",
            method,
            payload
        );
    }

    function emit(event, data) {
        if (!socket || !isConnected) {
            log("Emit failed — socket not connected.");
            return;
        }

        socket.emit(event, data);
        log("EMIT → " + event + " | " + JSON.stringify(data));
    }

    function disconnect() {
        if (socket) {
            socket.disconnect();
            socket = null;
            isConnected = false;
            log("Socket manually disconnected.");
        }
    }

    return { connect, emit, disconnect };
})();
