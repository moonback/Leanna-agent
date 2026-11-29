use crate::core::error::{AppError, AppResult};

#[derive(Clone, Copy, Debug, PartialEq)]
enum Token { Number(f64), Plus, Minus, Mul, Div, Rem, Pow, LParen, RParen, End }

struct Lexer<'a> { input: &'a [u8], pos: usize }
impl<'a> Lexer<'a> {
    fn new(input: &'a str) -> Self { Self { input: input.as_bytes(), pos: 0 } }
    fn next(&mut self) -> AppResult<Token> {
        while self.pos < self.input.len() && self.input[self.pos].is_ascii_whitespace() { self.pos += 1; }
        if self.pos >= self.input.len() { return Ok(Token::End); }
        let b = self.input[self.pos]; self.pos += 1;
        Ok(match b {
            b'+' => Token::Plus, b'-' => Token::Minus, b'*' => Token::Mul, b'/' => Token::Div,
            b'%' => Token::Rem, b'^' => Token::Pow, b'(' => Token::LParen, b')' => Token::RParen,
            b'0'..=b'9' | b'.' => {
                let start = self.pos - 1;
                while self.pos < self.input.len() && (self.input[self.pos].is_ascii_digit() || self.input[self.pos] == b'.') { self.pos += 1; }
                let s = std::str::from_utf8(&self.input[start..self.pos]).map_err(|_| AppError::Validation("Nombre invalide".into()))?;
                let n = s.parse::<f64>().map_err(|_| AppError::Validation(format!("Nombre invalide : {s}")))?;
                if !n.is_finite() { return Err(AppError::Validation("Les nombres doivent être finis.".into())); }
                Token::Number(n)
            }
            _ => return Err(AppError::Validation("Caractère interdit dans l'expression.".into())),
        })
    }
}

struct Parser<'a> { lexer: Lexer<'a>, current: Token, operations: usize }
impl<'a> Parser<'a> {
    fn new(s: &'a str) -> AppResult<Self> { let mut lexer=Lexer::new(s); let current=lexer.next()?; Ok(Self{lexer,current,operations:0}) }
    fn bump(&mut self)->AppResult<Token>{let old=self.current;self.current=self.lexer.next()?;Ok(old)}
    fn count(&mut self)->AppResult<()> { self.operations+=1; if self.operations>256 {Err(AppError::Validation("Expression trop complexe (256 opérations max).".into()))} else {Ok(())} }
    fn expression(&mut self)->AppResult<f64>{self.binary(0,0)}
    fn binary(&mut self,min_bp:u8,depth:usize)->AppResult<f64>{
        if depth>64{return Err(AppError::Validation("Expression trop imbriquée (64 niveaux max).".into()))}
        let mut lhs=match self.bump()? {
            Token::Number(n)=>n, Token::Plus=>self.binary(7,depth+1)?, Token::Minus=>-self.binary(7,depth+1)?,
            Token::LParen=>{let v=self.binary(0,depth+1)?;if self.bump()?!=Token::RParen{return Err(AppError::Validation("Parenthèse fermante manquante.".into()))}v},
            _=>return Err(AppError::Validation("Opérande attendue.".into()))
        };
        loop {
            let (l,r)=match self.current {Token::Plus=>(1,2),Token::Minus=>(1,2),Token::Mul=>(3,4),Token::Div=>(3,4),Token::Rem=>(3,4),Token::Pow=>(6,5),_=>break};
            if l<min_bp {break} let op=self.bump()?;let rhs=self.binary(r,depth+1)?;self.count()?;
            lhs=match op {Token::Plus=>lhs+rhs,Token::Minus=>lhs-rhs,Token::Mul=>lhs*rhs,Token::Div=>{if rhs==0.0{return Err(AppError::Validation("Division par zéro.".into()))}lhs/rhs},Token::Rem=>{if rhs==0.0{return Err(AppError::Validation("Modulo par zéro.".into()))}lhs%rhs},Token::Pow=>lhs.powf(rhs),_=>unreachable!()};
            if !lhs.is_finite() || lhs.abs()>1e100{return Err(AppError::Validation("Résultat hors limites.".into()))}
        } Ok(lhs)
    }
}
pub fn calculate(expression:&str)->AppResult<f64>{
    if expression.trim().is_empty()||expression.len()>2048{return Err(AppError::Validation("Expression vide ou trop longue (2048 caractères max).".into()))}
    let mut p=Parser::new(expression)?;let v=p.expression()?;if p.current!=Token::End{return Err(AppError::Validation("Texte inattendu après l'expression.".into()))}Ok(v)
}
#[cfg(test)] mod tests{
 use super::*;
 #[test]fn precedence_and_parentheses(){assert_eq!(calculate("2 + 3 * (4 - 1)").unwrap(),11.0);}
 #[test]fn exponent_is_right_associative(){assert_eq!(calculate("2^3^2").unwrap(),512.0);}
 #[test]fn rejects_division_by_zero(){assert!(calculate("1/0").is_err());}
 #[test]fn rejects_code_and_identifiers(){assert!(calculate("1+std::process::exit(0)").is_err());assert!(calculate("eval(1)").is_err());}
 #[test]fn rejects_deeply_nested_input(){let expr=format!("{}1{}","(".repeat(100),")".repeat(100));assert!(calculate(&expr).is_err());}
}
