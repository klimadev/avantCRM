# 05 — Renderização de Mídia e Imagens no Inbox (Padrão WhatsApp)

Este documento detalha a auditoria e as diretrizes de aprimoramento da apresentação de mensagens multimídia (imagens, vídeos, documentos e stickers) na Caixa de Entrada (Inbox) do avantCRM, elevando a experiência visual ao padrão de usabilidade de aplicativos de mensagens modernos como o WhatsApp.

---

## 1. Diagnóstico e Problemas Observados

| Problema observado | Causa técnica anterior | Melhoria aplicada / Diretriz |
|---|---|---|
| **Imagens excessivamente pequenas ou cortadas** | Restrições rígidas de `max-height` e falta de posicionamento relativo no container `.inbox-media`. | Ajuste de limites responsivos (`max-width: min(400px, 100%)`, `max-height: 380px`), preservando o `aspect-ratio` e garantindo o container com `position: relative`. |
| **Composição quebrada com legendas (`captions`)** | Legendas renderizadas como parágrafo solto sem espaçamento padronizado em relação à mídia. | Padronização da classe `.inbox-media-caption` com margens e padding simétricos, separando visualmente a mídia do texto descritivo. |
| **Botão de Zoom desalinhado** | `.inbox-media` sem `position: relative`, fazendo o botão absoluto (`.inbox-media-zoom`) flutuar fora do contexto correto. | Adição de `position: relative` em `.inbox-media` e posicionamento refinado do botão de zoom no canto inferior direito. |
| **Consistência entre enviadas e recebidas** | Espaçamentos assimétricos nas bolhas contendo mídia. | Unificação do layout flexbox do container de mídia para que bolhas `outgoing` e `incoming` respeitem os mesmos limites visuais. |

---

## 2. Especificação Técnica e Regras de Composição

1. **Containers de Mídia (`.inbox-media`):**
   - `position: relative; display: flex; flex-direction: column; overflow: hidden; border-radius: var(--ds-radius-12);`
2. **Imagens e Vídeos (`img`, `video`):**
   - `width: 100%; height: auto; max-height: 380px; object-fit: cover; border-radius: var(--ds-radius-12); background: var(--ds-surface-low);`
3. **Legendas (`.inbox-media-caption`):**
   - `padding: 6px 8px 2px; font-size: 13.5px; line-height: 1.4; color: inherit; word-break: break-word;`
4. **Stickers (`.inbox-sticker`):**
   - Preservados com dimensões fixas otimizadas (`168px × 168px`, fundo transparente, sem borda).
5. **Lightbox e Zoom (`.inbox-media-zoom`):**
   - Botão flutuante translúcido (`background: rgba(17, 19, 21, 0.72)`) com ícone de lupa/ampliação e suporte a acessibilidade (`aria-label`).

---

## 3. Cenários de Validação

- **Imagem vertical / retrato:** Renderizada com altura máxima delimitada (`380px`), centralizada e sem cortes nas extremidades essenciais.
- **Imagem horizontal / paisagem:** Ocupa a largura total da bolha com altura proporcional proporcional.
- **Imagem com legenda longa:** A legenda quebra linhas corretamente abaixo da imagem, mantendo o balão esteticamente balanceado.
- **Mídia em carregamento / erro:** Exibição elegante de placeholder com fundo sutil até o carregamento completo (`loading="lazy"` e `decoding="async"`).
