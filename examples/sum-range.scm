;; Reverses a linked list
(define (list-reverse lst)
  (let loop ([acc (list)]
             [rest   lst])
    (if (null? rest)
        acc
        (loop (cons (car rest) acc)
              (cdr rest)))))

;; Makes a list range 
(define (range-make from to)
  (let loop ([acc (list)]
             [n     from])
    (if (= n to)
        (list-reverse acc)
        (loop (cons n acc)
              (+ n 1)))))

;; Sums the elements of a linke dlist recursively
(define (list-sum lst)
  (let loop ([acc    0]
             [rest lst])
    (if (null? rest)
        acc
        (loop (+ acc (car rest))
              (cdr rest)))))

(display (list-sum (range-make 1 100001)))
(newline)
