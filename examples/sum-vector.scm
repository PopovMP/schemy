;; Makes a vector range
(define (range-make from to)
  (let* ([len   (- to from)]
         [range (make-vector len)])
    (do ([i 0    (+ i 1)]
         [e from (+ e 1)])
      ((= i len) range)
      (vector-set! range i e))))

;; Sums the elements of a vector
(define (vector-sum vec)
  (let ([len (vector-length vec)])
    (do ([i   0 (+ i 1)]
         [sum 0 (+ sum (vector-ref vec i))])
      ((= i len) sum))))

(display (vector-sum (range-make 1 100001)))
(newline)
