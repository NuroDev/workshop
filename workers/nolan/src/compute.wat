(module
	(func $fib (export "fib") (param $n i32) (result i32)
		(if (i32.le_s (local.get $n) (i32.const 1))
			(then (return (local.get $n)))
		)
		(i32.add
			(call $fib (i32.sub (local.get $n) (i32.const 1)))
			(call $fib (i32.sub (local.get $n) (i32.const 2)))
		)
	)
)
