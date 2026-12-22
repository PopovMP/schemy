(define a 42)

(define (print-a-1)
  (display a)
  (newline))

(define (print-a-2)
  (let ([a 64])
    (print-a-1)))

(print-a-1) ; => 42
(print-a-2) ; => 42
