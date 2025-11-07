import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executors;

public class Main {
    // In-memory todo list. Kept simple on purpose.
    private static final List<Todo> todos = new ArrayList<>();
    private static int nextId = 1;

    public static void main(String[] args) throws Exception {
        int port = 8080;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);

        // Static file handler for frontend (index.html, app.js, style.css)
        server.createContext("/", exchange -> {
            // Serve files from ./public
            serveStatic(exchange);
        });

        // API: GET /api/todos -> list all
        server.createContext("/api/todos", exchange -> {
            addCors(exchange);
            String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
            try {
                if ("OPTIONS".equals(method)) {
                    respond(exchange, 204, "");
                    return;
                }
                if ("GET".equals(method)) {
                    respondJson(exchange, 200, toJsonArray(todos));
                    return;
                }
                if ("POST".equals(method)) {
                    String body = readBody(exchange);
                    String text = readJsonField(body, "text");
                    if (text == null || text.trim().isEmpty()) {
                        respondJson(exchange, 400, jsonError("Text is required"));
                        return;
                    }
                    Todo t = new Todo(nextId++, text.trim(), false);
                    todos.add(t);
                    respondJson(exchange, 201, toJson(t));
                    return;
                }
                respondJson(exchange, 405, jsonError("Method Not Allowed"));
            } catch (Exception e) {
                respondJson(exchange, 500, jsonError("Server error: " + e.getMessage()));
            }
        });

        // API: PUT /api/todos/{id}/toggle and DELETE /api/todos/{id}
        server.createContext("/api/todo", exchange -> {
            addCors(exchange);
            String method = exchange.getRequestMethod().toUpperCase(Locale.ROOT);
            try {
                if ("OPTIONS".equals(method)) {
                    respond(exchange, 204, "");
                    return;
                }

                URI uri = exchange.getRequestURI();
                String path = uri.getPath(); // e.g., /api/todo/3/toggle or /api/todo/3
                String[] parts = path.split("/");
                if (parts.length < 4) {
                    respondJson(exchange, 400, jsonError("Invalid path"));
                    return;
                }

                int id = parseIntSafe(parts[3], -1);
                if (id <= 0) {
                    respondJson(exchange, 400, jsonError("Invalid id"));
                    return;
                }

                if ("PUT".equals(method)) {
                    if (parts.length >= 5 && "toggle".equalsIgnoreCase(parts[4])) {
                        Todo t = findById(id);
                        if (t == null) {
                            respondJson(exchange, 404, jsonError("Not found"));
                            return;
                        }
                        t.done = !t.done;
                        respondJson(exchange, 200, toJson(t));
                        return;
                    }
                    respondJson(exchange, 400, jsonError("Unknown action"));
                    return;
                }

                if ("DELETE".equals(method)) {
                    Todo t = findById(id);
                    if (t == null) {
                        respondJson(exchange, 404, jsonError("Not found"));
                        return;
                    }
                    todos.remove(t);
                    respond(exchange, 204, "");
                    return;
                }

                respondJson(exchange, 405, jsonError("Method Not Allowed"));
            } catch (Exception e) {
                respondJson(exchange, 500, jsonError("Server error: " + e.getMessage()));
            }
        });

        server.setExecutor(Executors.newFixedThreadPool(8));
        server.start();
        System.out.println("Server running on http://localhost:" + port + " - Press Ctrl+C to stop");
    }

    private static Todo findById(int id) {
        for (Todo t : todos) {
            if (t.id == id) return t;
        }
        return null;
    }

    private static void serveStatic(HttpExchange exchange) throws IOException {
        addCors(exchange);
        if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
            respond(exchange, 204, "");
            return;
        }

        String path = exchange.getRequestURI().getPath();
        if (path.equals("/")) path = "/index.html";

        Path base = Paths.get("public").toAbsolutePath().normalize();
        // Drop the leading '/' when resolving against base
        String relative = path.startsWith("/") ? path.substring(1) : path;
        Path filePath = base.resolve(relative).normalize();
        if (!filePath.startsWith(base)) {
            respond(exchange, 403, "Forbidden");
            return;
        }

        if (!Files.exists(filePath) || Files.isDirectory(filePath)) {
            filePath = base.resolve("index.html");
        }

        byte[] bytes = Files.readAllBytes(filePath);
        Headers headers = exchange.getResponseHeaders();
        headers.add("Content-Type", contentType(filePath.toString()));
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String contentType(String filename) {
        String lower = filename.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html")) return "text/html; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        return "text/plain; charset=utf-8";
    }

    private static void addCors(HttpExchange exchange) {
        Headers h = exchange.getResponseHeaders();
        h.add("Access-Control-Allow-Origin", "*");
        h.add("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        h.add("Access-Control-Allow-Headers", "Content-Type");
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        try (InputStream in = exchange.getRequestBody()) {
            byte[] data = in.readAllBytes();
            return new String(data, StandardCharsets.UTF_8);
        }
    }

    private static void respond(HttpExchange exchange, int code, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(code, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static void respondJson(HttpExchange exchange, int code, String json) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        respond(exchange, code, json);
    }

    private static int parseIntSafe(String s, int fallback) {
        try { return Integer.parseInt(s); } catch (Exception e) { return fallback; }
    }

    // Extremely tiny JSON helpers (manual). Works for our simple use-case.
    private static String jsonEscape(String s) {
        return s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n");
    }

    private static String toJson(Todo t) {
        return "{" +
                "\"id\":" + t.id + "," +
                "\"text\":\"" + jsonEscape(t.text) + "\"," +
                "\"done\":" + (t.done ? "true" : "false") +
                "}";
    }

    private static String toJsonArray(List<Todo> list) {
        StringBuilder sb = new StringBuilder();
        sb.append("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(toJson(list.get(i)));
        }
        sb.append("]");
        return sb.toString();
    }

    private static String jsonError(String message) {
        return "{\"error\":\"" + jsonEscape(message) + "\"}";
    }

    private static String readJsonField(String json, String field) {
        // Very naive parser: looks for "field":"value"
        if (json == null) return null;
        String needle = "\"" + field + "\"" + ":";
        int i = json.indexOf(needle);
        if (i == -1) return null;
        int start = json.indexOf('"', i + needle.length());
        if (start == -1) return null;
        int end = json.indexOf('"', start + 1);
        if (end == -1) return null;
        return json.substring(start + 1, end);
    }

    private static class Todo {
        int id;
        String text;
        boolean done;

        Todo(int id, String text, boolean done) {
            this.id = id;
            this.text = text;
            this.done = done;
        }
    }
}



