variable "aws_region" {
  description = "AWS Region where the resources will be deployed"
  type        = string
  default     = "eu-north-1"
}

variable "vpc_id" {
  description = "The ID of the existing VPC where the EC2 instance resides"
  type        = string
  default     = "vpc-0e820104106e5b208"
}

variable "ec2_security_group_id" {
  description = "The ID of the Security Group attached to the existing EC2 instance"
  type        = string
  default     = "sg-0e829571f09e20381"
}

variable "db_name" {
  description = "The name of the database to create"
  type        = string
  default     = "lee_db"
}

variable "db_username" {
  description = "The master username for the database"
  type        = string
  default     = "postgres"
}

variable "aws_access_key" {
  description = "AWS Access Key ID"
  type        = string
}

variable "aws_secret_key" {
  description = "AWS Secret Access Key"
  type        = string
}
