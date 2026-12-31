package br.guitarrero;

import com.sun.net.httpserver.HttpServer;
import java.io.File;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Conta sem senha: a junção igual à da web, as telas, e o jogo inteiro quando a rede falha. */
final class CloudCheck {
    private static void must(boolean ok, String what) { Check.must(ok, what); }
    private static final String COCO = "best2/coco-do-lobisomem/1/5";

    /** Os casos de tests/pack_test.mjs. */
    static void pack(File f) throws Exception {
        JSONArray all = new JSONArray(new String(Files.readAllBytes(f.toPath()), "UTF-8"));
        for (int i = 0; i < all.length(); i++) {
            JSONArray c = all.getJSONArray(i);
            String got = Pack.text(Pack.merge(new JSONObject(c.getString(0)), new JSONObject(c.getString(1))));
            // a ordem das seções na web é a da tabela; aqui, a do alfabeto: compara o conteúdo
            must(got.equals(sorted(c.getString(2))), "junção " + i + ":\n" + got + "\n" + sorted(c.getString(2)));
        }
        JSONObject p = Pack.empty();
        Pack.count(p, "tocou", "aaaaaa", 1, 100); Pack.count(p, "tocou", "aaaaaa", 1); Pack.count(p, "tocou", "bbbbbb", 1, 7);
        must(Pack.total(p, "tocou").toString().equals("[3,107]"), "contador: " + p);
        for (int i = 0; i < 50; i++) must(Cloud.newRescue().matches("([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}"), "chave de recuperação");
        System.out.println("  ok   pacote: " + all.length() + " junções iguais às da web");
    }
    private static String sorted(String json) {
        JSONObject o = new JSONObject(json);
        StringBuilder b = new StringBuilder("{");
        for (String k : Pack.keys(o)) b.append(b.length() == 1 ? "" : ",").append('"').append(k).append("\":").append(k.equals("v") ? "1" : inner(json, k));
        return b + "}";
    }
    private static String inner(String json, String k) {       // o trecho da seção, tal como a web o escreveu
        int from = json.indexOf("\"" + k + "\":{") + k.length() + 3, deep = 0;
        boolean text = false;
        for (int i = from; ; i++) {
            char c = json.charAt(i);
            if (c == '"') text = !text;
            else if (!text && c == '{') deep++;
            else if (!text && c == '}' && --deep == 0) return json.substring(from, i + 1);
        }
    }
    private static File vault(String n) { File f = new File(Check.out, n + "-conta.json"); f.delete(); Check.vault = f; return f; }
    private static void options(Check.Phone p) { Check.openOptions(p); p.step(16); }
    private static void open(Check.Phone p) { options(p); Check.option(p, "cloud"); must(p.g.screen == Game.Screen.CLOUD, "abrir Meu progresso: " + p.g.screen); p.step(16); }
    private static void answer(Check.Phone p) throws Exception { p.until(() -> !p.g.cloud.asking, 16, "resposta: " + p.g.cloud.notice); }

    /** Servidor de mentira: o que o aparelho manda, e o que faz quando não há resposta. */
    static void screens() throws Exception {
        List<String> seen = Collections.synchronizedList(new ArrayList<>());
        String[] reply = {null}; int[] code = {200};
        HttpServer h = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        h.createContext("/", e -> {
            if (!e.getRequestURI().getPath().startsWith("/conta/")) { e.sendResponseHeaders(404, -1); e.close(); return; }       // o ranking também procura o servidor
            String body = new String(e.getRequestBody().readAllBytes(), "UTF-8");
            seen.add(e.getRequestURI() + "|" + e.getRequestHeaders().getFirst("Authorization") + "|" + e.getRequestHeaders().getFirst("User-Agent") + "|" + body);
            byte[] b = (reply[0] != null ? reply[0] : "{\"rev\":" + seen.size() + ",\"now\":" + System.currentTimeMillis() + ",\"devices\":2,\"rescue\":false,\"code\":\"K7QF-2M9X\",\"ms\":300000}").getBytes("UTF-8");
            e.sendResponseHeaders(code[0], b.length); e.getResponseBody().write(b); e.close();
        });
        Check.server = "http://127.0.0.1:" + h.getAddress().getPort();
        Cloud.soon = 60;
        File f = vault("telas");
        Map<String, String> prefs = new HashMap<>();
        prefs.put(COCO, "1234 4"); prefs.put("offset", "90"); prefs.put("pad/x", "segredo"); prefs.put("aba", "Minha aba"); prefs.put("causo", "3");
        prefs.put("prize", "{\"v\":1,\"frag\":2,\"got\":[\"estreia\"],\"day\":0,\"met\":[],\"wear\":[]}");
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        options(p); p.shot("opcoes-conta"); p.g.go(Game.Screen.MENU); open(p); p.shot("conta-fora");
        // Sem servidor no ar (ainda não escuta): avisa e nada muda
        String[] real = {Check.server};
        code[0] = 500; reply[0] = "tropeçou";
        h.start();
        p.tap(200, 12 + 146); answer(p);
        must(!p.g.cloud.on() && p.g.cloud.notice.contains("Sem conexão") && !f.exists(), "falhou sem criar: " + p.g.cloud.notice);
        code[0] = 200; reply[0] = null;
        p.tap(200, 12 + 146); answer(p); p.step(16);
        must(p.g.cloud.on() && f.isFile(), "criar: " + p.g.cloud.notice);
        String[] one = seen.get(0).split("\\|"), two = seen.get(1).split("\\|");
        must(one[1].equals(two[1]) && one[1].matches("Bearer [A-Za-z0-9_-]{43}"), "sem resposta, tenta com a mesma chave");
        must(!prefs.getOrDefault("name", "").isEmpty() && two[3].contains(prefs.get("name")), "ganhou nome");
        must(two[3].contains("\"coco-do-lobisomem/1/5\":[1234,4,0]") && !two[3].contains("offset") && !two[3].contains("segredo") && !two[3].contains("Minha aba"), "o que sobe: " + two[3]);
        must(two[3].contains("\"got\":{\"estreia\":") && !two[3].contains("frag"), "as conquistas sobem, os fragmentos não: " + two[3]);
        p.shot("conta-dentro");
        must(!prefs.toString().contains(one[1].substring(7)), "a chave não pode ir para as preferências, que entram na cópia do Android");
        // Ajuste mudado sobe sozinho, uma vez, juntando os toques
        int n = seen.size();
        Cloud.soon = 3000;                                  // hora de verdade: numa máquina ocupada os três toques passam de 700 ms
        for (int i = 0; i < 3; i++) { prefs.put("bar", i % 2 == 0 ? "0" : "1"); p.step(1100); }
        p.until(() -> seen.size() > n, 16, "enviar o ajuste");
        Thread.sleep(150);
        must(seen.size() == n + 1 && seen.get(n).startsWith("/conta/gravar|") && seen.get(n).contains("\"bar\":[false"), "envio agrupado: " + (seen.size() - n));
        Cloud.soon = 60;
        // Código, recuperação e copiar
        p.tap(200, 12 + 104); answer(p); p.step(16); p.shot("conta-codigo");
        p.g.key(Game.Key.BACK); p.step(16);
        p.tap(500, 12 + 104); answer(p); p.step(16); p.shot("conta-recuperacao");
        String sent = seen.get(seen.size() - 1);
        p.tap(190, 12 + 306); must(p.copied.length() == 34 && sent.contains(p.copied), "copiar a chave: " + p.copied);
        p.g.key(Game.Key.BACK); p.step(16);
        for (String s : seen) must(!s.split("\\|")[0].contains(one[1].substring(7)) && s.split("\\|")[2].equals("rhythm-game/1.0"), "endereço ou aparelho no pedido: " + s);
        for (String s : p.logs) must(!s.contains(one[1].substring(7)) && !s.contains(p.copied), "chave no registro");
        // Durante a partida, o que vem de fora espera; e outro aparelho mudou as cordas
        reply[0] = "{\"err\":\"revisao\",\"rev\":50,\"now\":" + System.currentTimeMillis() + ",\"pack\":{\"v\":1,\"set\":{\"lanes\":[6," + (System.currentTimeMillis() + 5000) + "]},\"best\":{\"coco-do-lobisomem/1/5\":[9000,3,70],\"coco-do-lobisomem/0/5\":[10,1,5]},\"got\":{\"cem\":1700000000000,\"desconhecida\":5},\"car\":{\"causo\":5,\"meu-a1\":4,\"meu-b2\":1}}}";
        code[0] = 409;
        p.g.go(Game.Screen.MENU);
        int m = seen.size();
        prefs.put("tint", "0"); prefs.put("campanha", "{\"songs\":[],\"won\":{\"meu-a1\":2}}"); p.step(1100);
        p.until(() -> seen.size() > m, 16, "gravar"); p.until(() -> "6".equals(prefs.get("lanes")), 16, "aplicar o que veio");
        code[0] = 200; reply[0] = null;
        must(prefs.get(COCO).equals("9000 4") && prefs.get("best2/coco-do-lobisomem/0/5").equals("10 1") && prefs.get("tint").equals("0"), "junção: " + prefs);
        JSONObject car = new JSONObject(seen.get(m).split("\\|", 4)[3]).getJSONObject("pack").getJSONObject("car");
        must(car.similar(new JSONObject("{\"meu-a1\":2,\"causo\":3}")) && p.g.story.step() == 5 && "5".equals(prefs.get("causo")), "a história e a campanha sobem no mesmo car, e a história anda com o que veio: " + car + " " + p.g.story.step());
        must( new JSONObject(prefs.get("campanha")).similar(new JSONObject("{\"songs\":[],\"won\":{\"meu-a1\":4,\"meu-b2\":1}}")), "a campanha, na conta: " + seen.get(m) + " " + prefs.get("campanha"));
        must(prefs.get("prize").contains("\"frag\":2,\"got\":[\"estreia\",\"cem\"]"), "conquista de outro aparelho, sem fragmento: " + prefs.get("prize"));
        // Voltou mais tarde: a conta é a mesma, guardada em arquivo próprio
        p.g.close();
        prefs.put("hum", "0");                              // mudou e fechou antes de o jogo olhar: vale o que a pessoa fez
        Check.Phone q = new Check.Phone(800, prefs, null, true);
        q.step(16); must(q.g.cloud.on() && prefs.get("hum").equals("0"), "reabrir");
        q.step(16); must(q.g.screen == Game.Screen.PALS, "quem já tem conta lê uma vez que aparece na lista"); q.g.key(Game.Key.BACK); q.step(16); must(q.g.screen == Game.Screen.MENU, "o aviso não insiste");
        // Desligado por outro aparelho: sai da conta e fica com tudo
        reply[0] = "{\"err\":\"chave\"}"; code[0] = 403; prefs.put("strings", "0"); q.step(1100);
        q.until(() -> !q.g.cloud.on(), 16, "desligado de longe: " + q.g.cloud.said + q.g.cloud.dirty() + seen.subList(seen.size() - 2, seen.size()));
        must(!f.exists() && prefs.get(COCO).equals("9000 4"), "o progresso fica");
        open(q); must(q.g.cloud.notice.isEmpty(), "abrir limpa o aviso");
        reply[0] = null; code[0] = 200;
        q.tap(200, 12 + 146); answer(q); q.step(16);
        Check.on(q, "Apagar conta"); q.step(16); must(q.g.cloud.on(), "um toque só não apaga"); q.shot("conta-certeza"); Check.on(q, "Deixar como está"); q.step(16); must(q.g.cloud.on() && q.g.screen == Game.Screen.CLOUD, "desistir apagou");
        Check.on(q, "Apagar conta"); q.step(16); q.g.key(Game.Key.BACK); q.step(16); q.step(16); must(q.g.cloud.on() && q.g.screen == Game.Screen.CLOUD && !Check.has(q, "Deixar como está"), "o voltar do aparelho desiste");
        Check.on(q, "Apagar conta"); Check.on(q, "Apagar conta"); answer(q);
        must(!q.g.cloud.on() && !f.exists() && seen.get(seen.size() - 1).startsWith("/conta/apagar") && prefs.get(COCO).equals("9000 4"), "apagar a conta");
        q.step(16); q.shot("conta-apagada");
        q.g.close(); h.stop(0);
        Check.vault = null; Check.server = null;
        System.out.println("  ok   conta: cria, agrupa, junta, desliga e apaga; a chave só no arquivo dela e no cabeçalho");
    }

    /** Este aparelho entra pelo código na conta de uma página da web (tests/web_e2e.cjs), pelas telas. */
    static void phone(String url, String code) throws Exception {
        Check.server = url; Cloud.soon = 50;
        vault("web");
        Map<String, String> prefs = new HashMap<>();
        prefs.put(COCO, "777777 3"); prefs.put("best2/baiao-do-quintal/2/4", "4321 2"); prefs.put("name", "Chico"); prefs.put("speed", "0"); prefs.put("offset", "40");
        Check.Phone p = new Check.Phone(800, prefs, null, true);
        open(p);
        p.typed = "ERRADO99"; p.tap(500, 12 + 146); answer(p);
        must(!p.g.cloud.on() && p.g.cloud.notice.contains("não vale"), "código errado: " + p.g.cloud.notice);
        p.typed = code.toLowerCase(); p.tap(500, 12 + 146); answer(p); p.step(16); p.step(16);
        must(p.g.cloud.on(), "entrar: " + p.g.cloud.notice);
        p.shot("conta-com-web");
        p.until(() -> !p.g.cloud.dirty(), 1100, "gravar o que tinha aqui");
        String had = new JSONObject(prefs).toString();
        p.step(1100); prefs.put("speed", "2"); p.step(1100);
        p.until(() -> !p.g.cloud.dirty(), 1100, "gravar a velocidade");
        p.g.close();
        System.out.println(had);
    }
}
