resource "random_password" "db_password" {
  length           = 16
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_db_instance" "lee_postgres" {
  identifier        = "lee-database-instance"
  engine            = "postgres"
  engine_version    = "16"
  instance_class    = "db.t4g.micro"
  allocated_storage = 20

  db_name  = var.db_name
  username = var.db_username
  password = random_password.db_password.result

  vpc_security_group_ids = [aws_security_group.rds_sg.id]

  # For a production setup, we usually want Multi-AZ and deletion protection, 
  # but we turn these off to keep costs at absolute zero/minimum.
  multi_az               = false
  publicly_accessible    = false
  skip_final_snapshot    = true
  
  tags = {
    Name = "Lee Assistant RDS"
  }
}
