package com.holdyngs.agrootechhss.service;

import com.holdyngs.agrootechhss.domain.User;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

/**
 * Transactional email. Locally this hits MailHog on :1025 (see docker-compose);
 * in production the same SMTP settings point at Amazon SES.
 *
 * Delivery failures are logged, never propagated: a customer must still be able to
 * register when the mail relay is down (they can ask for the link again).
 */
@Service
public class MailService {
    private static final Logger log = LoggerFactory.getLogger(MailService.class);

    private final JavaMailSender mailer;
    private final String from;
    private final String frontendBaseUrl;

    public MailService(JavaMailSender mailer,
                       @Value("${app.mail-from}") String from,
                       @Value("${app.frontend-base-url}") String frontendBaseUrl) {
        this.mailer = mailer;
        this.from = from;
        this.frontendBaseUrl = frontendBaseUrl;
    }

    @Async
    public void sendVerification(User user, String token) {
        boolean fr = isFrench(user);
        String link = frontendBaseUrl + "/" + locale(user) + "/verify-email?token=" + encode(token);
        String subject = fr
                ? "Confirmez votre adresse e-mail — HAGROTECHHS"
                : "Confirm your email address — HAGROTECHHS";
        String body = fr
                ? paragraphs("Bonjour " + user.getName() + ",",
                    "Bienvenue sur HAGROTECHHS, le service d'analyse de sol par satellite de "
                        + "HOLDYNGS AGROOTECHHSS.",
                    "Confirmez votre adresse e-mail pour pouvoir lancer vos analyses :",
                    link,
                    "Ce lien expire dans 24 heures. Si vous n'êtes pas à l'origine de cette "
                        + "inscription, ignorez ce message.")
                : paragraphs("Hello " + user.getName() + ",",
                    "Welcome to HAGROTECHHS, the satellite soil-analysis service by "
                        + "HOLDYNGS AGROOTECHHSS.",
                    "Confirm your email address so you can launch analyses:",
                    link,
                    "This link expires in 24 hours. If you did not sign up, ignore this message.");
        send(user.getEmail(), subject, body);
    }

    @Async
    public void sendPasswordReset(User user, String token) {
        boolean fr = isFrench(user);
        String link = frontendBaseUrl + "/" + locale(user) + "/reset-password?token=" + encode(token);
        String subject = fr
                ? "Réinitialisation de votre mot de passe — HAGROTECHHS"
                : "Reset your password — HAGROTECHHS";
        String body = fr
                ? paragraphs("Bonjour " + user.getName() + ",",
                    "Vous avez demandé à réinitialiser votre mot de passe :",
                    link,
                    "Ce lien expire dans 1 heure et ne peut servir qu'une fois. Si vous n'avez "
                        + "rien demandé, votre mot de passe reste inchangé.")
                : paragraphs("Hello " + user.getName() + ",",
                    "You asked to reset your password:",
                    link,
                    "This link expires in 1 hour and can only be used once. If you did not ask "
                        + "for it, your password stays unchanged.");
        send(user.getEmail(), subject, body);
    }

    private void send(String to, String subject, String body) {
        try {
            MimeMessage msg = mailer.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, false, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body);
            mailer.send(msg);
        } catch (Exception e) {
            log.error("Could not send \"{}\" to {}: {}", subject, to, e.getMessage());
        }
    }

    private static boolean isFrench(User u) { return !"en".equals(u.getPreferredLocale()); }
    private static String locale(User u) { return isFrench(u) ? "fr" : "en"; }
    private static String encode(String s) { return URLEncoder.encode(s, StandardCharsets.UTF_8); }
    private static String paragraphs(String... lines) { return String.join("\n\n", lines); }
}
