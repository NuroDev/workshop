use hello::greet;

#[test]
fn greets_by_name() {
    assert_eq!(greet("world"), "Hello, world!");
}
