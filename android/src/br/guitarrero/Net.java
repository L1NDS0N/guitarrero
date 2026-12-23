package br.guitarrero;

import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.util.Collections;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;
import javax.net.ssl.TrustManagerFactory;

/** TLS do app. O Android anterior ao 7.1 não conhece a raiz da Let's Encrypt, que o GitHub e o servidor usam. */
final class Net {
    private static SSLSocketFactory factory;

    static synchronized SSLSocketFactory ssl() { return factory != null ? factory : (SSLSocketFactory) SSLSocketFactory.getDefault(); }

    /** Confia nas raízes do sistema e em mais uma. A verificação do certificado continua completa. */
    static synchronized void trustAlso(InputStream pem) throws GeneralSecurityException, IOException {
        KeyStore system = KeyStore.getInstance("AndroidCAStore"), all = KeyStore.getInstance(KeyStore.getDefaultType());
        system.load(null, null);
        all.load(null, null);
        for (String a : Collections.list(system.aliases())) all.setCertificateEntry(a, system.getCertificate(a));
        try (InputStream in = pem) { all.setCertificateEntry("isrg-root-x1", CertificateFactory.getInstance("X.509").generateCertificate(in)); }
        TrustManagerFactory t = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        t.init(all);
        SSLContext c = SSLContext.getInstance("TLS");
        c.init(null, t.getTrustManagers(), null);
        factory = c.getSocketFactory();
    }
}
