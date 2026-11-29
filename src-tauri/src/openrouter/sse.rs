//! Minimal Server-Sent Events decoder (WHATWG event-stream subset used by OpenRouter).
//! Bytes may arrive split anywhere, including inside a UTF-8 sequence or a CRLF.

#[derive(Default)]
pub struct SseDecoder {
    buf: Vec<u8>,
    data: Vec<String>,
}

impl SseDecoder {
    /// Feeds raw bytes and returns the `data` payload of every completed event.
    /// Comment lines (`: OPENROUTER PROCESSING`) and non-data fields are ignored.
    pub fn feed(&mut self, chunk: &[u8]) -> Vec<String> {
        self.buf.extend_from_slice(chunk);
        let mut events = Vec::new();
        while let Some(pos) = self.buf.iter().position(|&b| b == b'\n') {
            let mut line: Vec<u8> = self.buf.drain(..=pos).collect();
            line.pop();
            if line.last() == Some(&b'\r') {
                line.pop();
            }
            let line = String::from_utf8_lossy(&line);
            if line.is_empty() {
                if !self.data.is_empty() {
                    events.push(self.data.join("\n"));
                    self.data.clear();
                }
            } else if let Some(value) = line.strip_prefix("data:") {
                self.data.push(value.strip_prefix(' ').unwrap_or(value).to_string());
            }
        }
        events
    }

    /// Flushes a final event not followed by a blank line (stream closed abruptly).
    pub fn finish(&mut self) -> Option<String> {
        let rest = std::mem::take(&mut self.buf);
        let line = String::from_utf8_lossy(&rest);
        if let Some(value) = line.trim_end_matches(['\r', '\n']).strip_prefix("data:") {
            self.data.push(value.trim_start().to_string());
        }
        (!self.data.is_empty()).then(|| std::mem::take(&mut self.data).join("\n"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_events_and_skips_comments() {
        let mut d = SseDecoder::default();
        let ev = d.feed(b": OPENROUTER PROCESSING\n\ndata: {\"a\":1}\n\ndata: [DONE]\n\n");
        assert_eq!(ev, vec!["{\"a\":1}", "[DONE]"]);
    }

    #[test]
    fn handles_chunks_split_mid_line_and_crlf() {
        let mut d = SseDecoder::default();
        assert!(d.feed(b"data: {\"x\"").is_empty());
        assert!(d.feed(b":\"h\xc3").is_empty());
        let ev = d.feed(b"\xa9\"}\r\n\r\n");
        assert_eq!(ev, vec!["{\"x\":\"h\u{e9}\"}"]);
    }

    #[test]
    fn joins_multiline_data() {
        let mut d = SseDecoder::default();
        assert_eq!(d.feed(b"data: a\ndata: b\n\n"), vec!["a\nb"]);
    }

    #[test]
    fn finish_returns_unterminated_event() {
        let mut d = SseDecoder::default();
        assert!(d.feed(b"data: tail").is_empty());
        assert_eq!(d.finish().as_deref(), Some("tail"));
        assert_eq!(d.finish(), None);
    }
}
