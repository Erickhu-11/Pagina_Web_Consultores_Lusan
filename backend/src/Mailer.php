<?php
declare(strict_types=1);

require_once __DIR__ . '/../lib/PHPMailer/Exception.php';
require_once __DIR__ . '/../lib/PHPMailer/PHPMailer.php';
require_once __DIR__ . '/../lib/PHPMailer/SMTP.php';

use PHPMailer\PHPMailer\PHPMailer;

/**
 * Envío de correos.
 *  - Si config.php tiene datos SMTP → se envía por SMTP (recomendado: un buzón de @ehslusan.com).
 *  - Si no → se usa el correo del propio servidor (función mail() de PHP), que en cPanel funciona sin configurar nada.
 */
final class Mailer
{
    public static function usesSmtp(): bool
    {
        $smtp = config('smtp', []);
        // Si la contraseña del buzón quedó sin completar, se usa el correo del servidor
        return !empty($smtp['host']) && !preg_match('/^(ESCRIBIR|cambiar)/i', (string)($smtp['pass'] ?? ''));
    }

    /**
     * @throws \PHPMailer\PHPMailer\Exception si el envío falla
     */
    public static function send(string $to, string $subject, string $html, ?string $replyTo = null, ?string $replyName = null): void
    {
        $mail = new PHPMailer(true);
        $smtp = config('smtp', []);
        if (self::usesSmtp()) {
            $mail->isSMTP();
            $mail->Host = $smtp['host'];
            $mail->Port = (int)($smtp['port'] ?? 587);
            if (!empty($smtp['user'])) {
                $mail->SMTPAuth = true;
                $mail->Username = $smtp['user'];
                $mail->Password = $smtp['pass'] ?? '';
                $mail->SMTPSecure = $mail->Port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
            } else {
                $mail->SMTPAuth = false;
                $mail->SMTPAutoTLS = false;
            }
        } else {
            $mail->isMail();
        }
        $mail->CharSet = 'UTF-8';
        $mail->setFrom(config('from_email', 'no-reply@ehslusan.com'), config('from_name', 'Consultores LUSAN'));
        $mail->addAddress($to);
        if ($replyTo) {
            $mail->addReplyTo($replyTo, $replyName ?? '');
        }
        $mail->isHTML(true);
        $mail->Subject = $subject;
        $mail->Body = $html;
        $mail->AltBody = self::toText($html);
        $mail->send();
    }

    /** Plantilla HTML común de los correos de LUSAN. */
    public static function layout(string $title, string $contentHtml, string $footerHtml = ''): string
    {
        $site = rtrim((string)config('site_url', ''), '/');
        $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
        return '<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $e($title) . '</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;">
        <tr><td style="background:linear-gradient(90deg,#2DB87A,#1C4E82);background-color:#1C4E82;padding:22px 28px;">
          <img src="' . $e($site) . '/PNGS/LOGO_BLANCO.png" alt="LUSAN" height="36" style="height:36px;display:block;border:0;" />
        </td></tr>
        <tr><td style="padding:28px 28px 8px;color:#1f2937;font-size:15px;line-height:1.65;">' . $contentHtml . '</td></tr>
        <tr><td style="padding:20px 28px 26px;color:#94a3b8;font-size:12px;line-height:1.6;border-top:1px solid #eef2f6;">'
            . ($footerHtml !== '' ? $footerHtml . '<br>' : '')
            . 'Consultores LUSAN · Salud, seguridad y ambiente · <a href="' . $e($site) . '" style="color:#1C4E82;">' . $e(preg_replace('#^https?://#', '', $site)) . '</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>';
    }

    public static function button(string $url, string $label): string
    {
        $e = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
        return '<a href="' . $e($url) . '" style="display:inline-block;background:#2DB87A;color:#ffffff;padding:12px 26px;border-radius:8px;text-decoration:none;font-weight:bold;">' . $e($label) . '</a>';
    }

    private static function toText(string $html): string
    {
        $text = preg_replace('#<(br|/p|/tr|/h\d)[^>]*>#i', "\n", $html);
        $text = preg_replace('#<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>#is', '$2 ($1)', $text);
        $text = html_entity_decode(strip_tags($text), ENT_QUOTES, 'UTF-8');
        return trim(preg_replace("/\n\s*\n\s*\n+/", "\n\n", preg_replace('/[ \t]+/', ' ', $text)));
    }
}
